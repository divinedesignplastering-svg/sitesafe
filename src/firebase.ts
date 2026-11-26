import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Unsubscribe,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  HrAuditLogEntry,
  HrRecordAuditMeta,
  UserRole,
  WorkspaceInvite,
  WorkspaceMemberInfo,
} from './types/ohs';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function getAuthIdToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export function sanitizeId(raw: string, fallback = 'rec'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function truncateString(raw: string | undefined | null, maxLen: number): string {
  return (raw ?? '').trim().slice(0, maxLen);
}

/**
 * Removes oversized base64 images (> 120KB) and PDFs (> 200KB) before cloud sync
 * so Firestore documents always remain safely below the 1MB limit while preserving
 * file names, hashes, and compliance metadata.
 */
export function sanitizePayloadForCloud<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.startsWith('data:image/') && value.length > 120_000) {
      return '' as unknown as T;
    }
    if (value.startsWith('data:application/pdf') && value.length > 200_000) {
      return '' as unknown as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizePayloadForCloud(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = sanitizePayloadForCloud(v);
      }
    }
    return out as T;
  }
  return value;
}

export interface CloudWorkspaceContext {
  workspaceId: string;
  workspaceName: string;
  ownerId: string;
  authorizedUids: string[];
  userRole: UserRole;
}

export async function ensureUserProfileAndWorkspace(
  user: User,
  companyName: string,
  preferredWorkspaceId?: string
): Promise<CloudWorkspaceContext> {
  const uid = sanitizeId(user.uid, 'user');
  const email = truncateString(user.email || 'user@example.com', 254);
  const displayName = truncateString(user.displayName || email.split('@')[0] || 'OHS User', 160);
  const defaultRole: UserRole = 'supervisor';

  // 1. Ensure /users/{uid}
  const userPath = `users/${uid}`;
  let resolvedRole: UserRole = defaultRole;
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid,
        displayName,
        email,
        role: defaultRole,
        department: 'Site Operations',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data();
      if (data.role === 'hr_auditor' || data.role === 'supervisor') {
        resolvedRole = data.role;
      }
      await updateDoc(userRef, {
        displayName,
        email,
        department: truncateString(
          typeof data.department === 'string' ? data.department : 'Site Operations',
          120
        ),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  // 2. Ensure /workspaces/{workspaceId}
  const targetWorkspaceId = sanitizeId(
    preferredWorkspaceId && preferredWorkspaceId.trim().length > 0
      ? preferredWorkspaceId.trim()
      : `ws_${uid.slice(0, 24)}`,
    'ws_default'
  );
  const workspacePath = `workspaces/${targetWorkspaceId}`;

  try {
    const wsRef = doc(db, 'workspaces', targetWorkspaceId);
    const wsSnap = await getDoc(wsRef);

    if (!wsSnap.exists()) {
      const wsName = truncateString(companyName || 'SiteGuard OHS Workspace', 160);
      await setDoc(wsRef, {
        name: wsName,
        ownerId: uid,
        authorizedUids: [uid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const memberRef = doc(db, 'workspaces', targetWorkspaceId, 'members', uid);
      await setDoc(memberRef, {
        userId: uid,
        workspaceOwnerId: uid,
        email,
        displayName,
        role: 'hr_auditor',
        addedBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return {
        workspaceId: targetWorkspaceId,
        workspaceName: wsName,
        ownerId: uid,
        authorizedUids: [uid],
        userRole: 'hr_auditor',
      };
    }

    const wsData = wsSnap.data();
    const ownerId = String(wsData.ownerId || uid);
    const authorizedUids = Array.isArray(wsData.authorizedUids)
      ? (wsData.authorizedUids as string[]).slice(0, 10)
      : [ownerId];

    // Check member role inside this workspace (every workspace owner is HR Auditor / Admin of their own tenant)
    let memberRole: UserRole = ownerId === uid ? 'hr_auditor' : resolvedRole;
    try {
      const memberSnap = await getDoc(doc(db, 'workspaces', targetWorkspaceId, 'members', uid));
      if (memberSnap.exists()) {
        const mRole = memberSnap.data().role;
        if (mRole === 'hr_auditor' || mRole === 'supervisor') {
          memberRole = mRole;
        }
      }
    } catch {
      // Fall back to owner/resolved role if member doc is not yet created
    }

    return {
      workspaceId: targetWorkspaceId,
      workspaceName: String(wsData.name || companyName || 'SiteGuard OHS Workspace'),
      ownerId,
      authorizedUids,
      userRole: memberRole,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, workspacePath);
  }
}

export type CloudRecordType =
  | 'site'
  | 'incident'
  | 'hazard'
  | 'inspection'
  | 'swms'
  | 'sds'
  | 'induction'
  | 'signOn'
  | 'floorPlanMarker'
  | 'customTemplate'
  | 'branding'
  | 'toolboxTalk'
  | 'correctiveAction';

export interface CloudOhsRecordDoc {
  id: string;
  recordType: CloudRecordType;
  siteId: string;
  workspaceId: string;
  workspaceOwnerId: string;
  authorizedUids: string[];
  title: string;
  status: string;
  payload: Record<string, unknown>;
  missingFieldsCount: number;
  hrAuditStatus: 'Pending Review' | 'Missing Data' | 'Verified';
  hrAuditNotes: string;
  hrReviewedBy: string;
  hrReviewedAt: string;
  updatedBy: string;
  updatedByRole: UserRole;
}

export async function upsertCloudRecord(params: {
  ctx: CloudWorkspaceContext;
  recordId: string;
  recordType: CloudRecordType;
  siteId: string;
  title: string;
  status: string;
  payload: Record<string, unknown>;
  missingFieldsCount: number;
  auditMeta?: HrRecordAuditMeta;
  actorName: string;
}): Promise<void> {
  const safeRecordId = sanitizeId(params.recordId, 'rec');
  const safeSiteId = sanitizeId(params.siteId || 'global', 'global');
  const docPath = `workspaces/${params.ctx.workspaceId}/records/${safeRecordId}`;
  const ref = doc(db, 'workspaces', params.ctx.workspaceId, 'records', safeRecordId);

  const authorizedUids = Array.from(
    new Set([params.ctx.ownerId, ...params.ctx.authorizedUids])
  ).slice(0, 10);

  const sanitizedPayload = sanitizePayloadForCloud(params.payload);
  const meta: HrRecordAuditMeta = params.auditMeta ?? {
    hrAuditStatus: params.missingFieldsCount > 0 ? 'Missing Data' : 'Pending Review',
    hrAuditNotes: '',
    hrReviewedBy: '',
    hrReviewedAt: '',
    updatedBy: params.actorName,
    updatedByRole: params.ctx.userRole,
  };

  try {
    const existingSnap = await getDoc(ref);
    const commonFields = {
      siteId: safeSiteId,
      authorizedUids,
      title: truncateString(params.title || safeRecordId, 300) || safeRecordId,
      status: truncateString(params.status || 'Active', 60),
      payload: sanitizedPayload,
      missingFieldsCount: Math.max(0, Math.min(50, Math.floor(params.missingFieldsCount))),
      hrAuditStatus: meta.hrAuditStatus,
      hrAuditNotes: truncateString(meta.hrAuditNotes, 2000),
      hrReviewedBy: truncateString(meta.hrReviewedBy, 160),
      hrReviewedAt: truncateString(meta.hrReviewedAt, 64),
      updatedBy: truncateString(params.actorName || 'Site User', 160),
      updatedByRole: params.ctx.userRole,
      updatedAt: serverTimestamp(),
    };

    if (!existingSnap.exists()) {
      await setDoc(ref, {
        recordType: params.recordType,
        workspaceId: params.ctx.workspaceId,
        workspaceOwnerId: params.ctx.ownerId,
        ...commonFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, commonFields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteCloudRecord(
  workspaceId: string,
  recordId: string
): Promise<void> {
  const safeRecordId = sanitizeId(recordId, 'rec');
  const docPath = `workspaces/${workspaceId}/records/${safeRecordId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'records', safeRecordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function appendCloudHrAuditLog(params: {
  ctx: CloudWorkspaceContext;
  logId: string;
  recordId: string;
  recordType: string;
  recordRef: string;
  siteName: string;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  action: string;
  fieldsUpdated: string;
  notes: string;
}): Promise<void> {
  const safeLogId = sanitizeId(params.logId, 'log');
  const docPath = `workspaces/${params.ctx.workspaceId}/auditLogs/${safeLogId}`;
  const authorizedUids = Array.from(
    new Set([params.ctx.ownerId, ...params.ctx.authorizedUids])
  ).slice(0, 10);

  try {
    await setDoc(doc(db, 'workspaces', params.ctx.workspaceId, 'auditLogs', safeLogId), {
      workspaceId: params.ctx.workspaceId,
      workspaceOwnerId: params.ctx.ownerId,
      authorizedUids,
      recordId: sanitizeId(params.recordId, 'rec'),
      recordType: truncateString(params.recordType, 40) || 'record',
      recordRef: truncateString(params.recordRef, 120),
      siteName: truncateString(params.siteName, 160),
      actorUid: sanitizeId(params.actorUid, 'user'),
      actorName: truncateString(params.actorName, 160) || 'HR Auditor',
      actorEmail: truncateString(params.actorEmail, 254) || 'hr@example.com',
      actorRole: params.ctx.userRole,
      action: truncateString(params.action, 160) || 'HR Audit Edit',
      fieldsUpdated: truncateString(params.fieldsUpdated, 500),
      notes: truncateString(params.notes, 2000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function addWorkspaceMember(params: {
  ctx: CloudWorkspaceContext;
  memberUid: string;
  email: string;
  displayName: string;
  role: UserRole;
  addedByUid: string;
}): Promise<string[]> {
  const safeUid = sanitizeId(params.memberUid, 'member');
  const memberPath = `workspaces/${params.ctx.workspaceId}/members/${safeUid}`;
  const nextAuthorized = Array.from(
    new Set([params.ctx.ownerId, ...params.ctx.authorizedUids, safeUid])
  ).slice(0, 10);

  try {
    await setDoc(doc(db, 'workspaces', params.ctx.workspaceId, 'members', safeUid), {
      userId: safeUid,
      workspaceOwnerId: params.ctx.ownerId,
      email: truncateString(params.email, 254),
      displayName: truncateString(params.displayName, 160) || 'Team Member',
      role: params.role,
      addedBy: sanitizeId(params.addedByUid, 'owner'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'workspaces', params.ctx.workspaceId), {
      authorizedUids: nextAuthorized,
      updatedAt: serverTimestamp(),
    });
    return nextAuthorized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, memberPath);
  }
}

export async function removeWorkspaceMember(params: {
  ctx: CloudWorkspaceContext;
  memberUid: string;
}): Promise<string[]> {
  const safeUid = sanitizeId(params.memberUid, 'member');
  const memberPath = `workspaces/${params.ctx.workspaceId}/members/${safeUid}`;
  const nextAuthorized = params.ctx.authorizedUids
    .filter((u) => u !== safeUid || u === params.ctx.ownerId)
    .slice(0, 10);

  try {
    await deleteDoc(doc(db, 'workspaces', params.ctx.workspaceId, 'members', safeUid));
    await updateDoc(doc(db, 'workspaces', params.ctx.workspaceId), {
      authorizedUids: nextAuthorized.length > 0 ? nextAuthorized : [params.ctx.ownerId],
      updatedAt: serverTimestamp(),
    });
    return nextAuthorized;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, memberPath);
  }
}

export function subscribeToWorkspaceRecords(
  workspaceId: string,
  userUid: string,
  onData: (records: CloudOhsRecordDoc[]) => void
): Unsubscribe {
  const colPath = `workspaces/${workspaceId}/records`;
  const q = query(
    collection(db, 'workspaces', workspaceId, 'records'),
    where('authorizedUids', 'array-contains', userUid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: CloudOhsRecordDoc[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CloudOhsRecordDoc, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export async function createWorkspaceInvite(params: {
  ctx: CloudWorkspaceContext;
  inviteId: string;
  email: string;
  displayName: string;
  role: UserRole;
  invitedByUid: string;
}): Promise<WorkspaceInvite> {
  const safeId = sanitizeId(params.inviteId, 'inv');
  const cleanEmail = truncateString(params.email.toLowerCase(), 254);
  const cleanName = truncateString(params.displayName || cleanEmail.split('@')[0], 160) || 'Team Member';
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const docPath = `workspaces/${params.ctx.workspaceId}/invites/${safeId}`;

  try {
    await setDoc(doc(db, 'workspaces', params.ctx.workspaceId, 'invites', safeId), {
      workspaceId: params.ctx.workspaceId,
      workspaceOwnerId: params.ctx.ownerId,
      email: cleanEmail,
      displayName: cleanName,
      role: params.role,
      status: 'pending',
      invitedBy: sanitizeId(params.invitedByUid, 'owner'),
      expiresAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: safeId,
      workspaceId: params.ctx.workspaceId,
      email: cleanEmail,
      displayName: cleanName,
      role: params.role,
      status: 'pending',
      invitedBy: params.invitedByUid,
      createdAt: new Date().toISOString(),
      expiresAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function revokeWorkspaceInvite(
  workspaceId: string,
  inviteId: string
): Promise<void> {
  const safeId = sanitizeId(inviteId, 'inv');
  const docPath = `workspaces/${workspaceId}/invites/${safeId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'invites', safeId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export function subscribeToWorkspaceInvites(
  workspaceId: string,
  ownerUid: string,
  onData: (invites: WorkspaceInvite[]) => void
): Unsubscribe {
  const colPath = `workspaces/${workspaceId}/invites`;
  const q = query(
    collection(db, 'workspaces', workspaceId, 'invites'),
    where('workspaceOwnerId', '==', ownerUid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: WorkspaceInvite[] = snapshot.docs.map((d) => {
        const data = d.data();
        const ts =
          data.createdAt && typeof data.createdAt.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();
        return {
          id: d.id,
          workspaceId: String(data.workspaceId || workspaceId),
          email: String(data.email || ''),
          displayName: String(data.displayName || ''),
          role: (data.role === 'hr_auditor' ? 'hr_auditor' : 'supervisor') as UserRole,
          status: (data.status === 'accepted' || data.status === 'revoked'
            ? data.status
            : 'pending') as WorkspaceInvite['status'],
          invitedBy: String(data.invitedBy || ''),
          createdAt: ts,
          expiresAt: String(data.expiresAt || ''),
        };
      });
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export function subscribeToWorkspaceAuditLogs(
  workspaceId: string,
  userUid: string,
  onData: (logs: HrAuditLogEntry[]) => void
): Unsubscribe {
  const colPath = `workspaces/${workspaceId}/auditLogs`;
  const q = query(
    collection(db, 'workspaces', workspaceId, 'auditLogs'),
    where('authorizedUids', 'array-contains', userUid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: HrAuditLogEntry[] = snapshot.docs.map((d) => {
        const data = d.data();
        const ts =
          data.createdAt && typeof data.createdAt.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();
        return {
          id: d.id,
          recordId: String(data.recordId || ''),
          recordType: String(data.recordType || ''),
          recordRef: String(data.recordRef || ''),
          siteName: String(data.siteName || ''),
          actorUid: String(data.actorUid || ''),
          actorName: String(data.actorName || ''),
          actorEmail: String(data.actorEmail || ''),
          actorRole: (data.actorRole === 'hr_auditor' ? 'hr_auditor' : 'supervisor') as UserRole,
          action: String(data.action || ''),
          fieldsUpdated: String(data.fieldsUpdated || ''),
          notes: String(data.notes || ''),
          timestamp: ts,
        };
      });
      list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}

export function subscribeToWorkspaceMembers(
  workspaceId: string,
  ownerUid: string,
  onData: (members: WorkspaceMemberInfo[]) => void
): Unsubscribe {
  const colPath = `workspaces/${workspaceId}/members`;
  const q = query(
    collection(db, 'workspaces', workspaceId, 'members'),
    where('workspaceOwnerId', '==', ownerUid)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: WorkspaceMemberInfo[] = snapshot.docs.map((d) => {
        const data = d.data();
        const ts =
          data.createdAt && typeof data.createdAt.toDate === 'function'
            ? data.createdAt.toDate().toISOString()
            : new Date().toISOString();
        return {
          userId: String(data.userId || d.id),
          email: String(data.email || ''),
          displayName: String(data.displayName || ''),
          role: (data.role === 'hr_auditor' ? 'hr_auditor' : 'supervisor') as UserRole,
          addedAt: ts,
        };
      });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, colPath);
    }
  );
}
