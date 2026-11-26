/**
 * Phase 0 Payload-First Security Test Specification for SiteGuard OHS Firestore Rules.
 * Verifies all "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  pillar: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_SECURITY_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated record read',
    pillar: 'Pillar 1 — Auth & Default Deny',
    operation: 'get',
    path: '/workspaces/ws_main/records/inc_001',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email admin spoof',
    pillar: 'Red Team — Email Spoofing Test',
    operation: 'get',
    path: '/users/uid_other',
    auth: { uid: 'uid_spoof', email: 'divinedesignplastering@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Self-role escalation on profile create',
    pillar: 'Pillar 4 — Tiered Identity Logic',
    operation: 'create',
    path: '/users/uid_worker',
    auth: { uid: 'uid_worker', email: 'worker@example.com', email_verified: true },
    payload: {
      uid: 'uid_worker',
      displayName: 'Site Worker',
      email: 'worker@example.com',
      role: 'hr_auditor',
      department: 'Site Ops',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Self-role escalation on profile update',
    pillar: 'Pillar 4 — Tiered Identity Logic',
    operation: 'update',
    path: '/users/uid_worker',
    auth: { uid: 'uid_worker', email: 'worker@example.com', email_verified: true },
    payload: { role: 'hr_auditor' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Cross-user PII read',
    pillar: 'Pillar 6 — PII Isolation',
    operation: 'get',
    path: '/users/uid_owner',
    auth: { uid: 'uid_other', email: 'other@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow field injection on record create',
    pillar: 'Pillar 2 — Validation Blueprints (hasOnly)',
    operation: 'create',
    path: '/workspaces/ws_main/records/inc_shadow',
    auth: { uid: 'uid_owner', email: 'owner@example.com', email_verified: true },
    payload: {
      recordType: 'incident',
      siteId: 'site_1',
      workspaceId: 'ws_main',
      workspaceOwnerId: 'uid_owner',
      authorizedUids: ['uid_owner'],
      title: 'Test',
      status: 'Reported',
      payload: {},
      missingFieldsCount: 0,
      hrAuditStatus: 'Pending Review',
      hrAuditNotes: '',
      hrReviewedBy: '',
      hrReviewedAt: '',
      updatedBy: 'Owner',
      updatedByRole: 'supervisor',
      ghostField: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Path variable ID poisoning',
    pillar: 'Pillar 3 — Path Variable Hardening',
    operation: 'create',
    path: '/workspaces/ws_main/records/' + 'a'.repeat(180),
    auth: { uid: 'uid_owner', email: 'owner@example.com', email_verified: true },
    payload: { title: 'Poisoned ID' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client timestamp forgery on create',
    pillar: 'Temporal Integrity',
    operation: 'create',
    path: '/workspaces/ws_main/records/inc_fake_time',
    auth: { uid: 'uid_owner', email: 'owner@example.com', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z', updatedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable workspaceOwnerId hijacking on update',
    pillar: 'Immortal Field Rule',
    operation: 'update',
    path: '/workspaces/ws_main/records/inc_001',
    auth: { uid: 'uid_member', email: 'member@example.com', email_verified: true },
    payload: { workspaceOwnerId: 'uid_attacker' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unbounded authorizedUids array exhaustion',
    pillar: 'Pillar 5 — Total Array Guarding',
    operation: 'update',
    path: '/workspaces/ws_main',
    auth: { uid: 'uid_owner', email: 'owner@example.com', email_verified: true },
    payload: {
      authorizedUids: Array.from({ length: 15 }, (_, i) => `uid_${i}`),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Immutable HR audit log tampering',
    pillar: 'Audit Log Immutability',
    operation: 'delete',
    path: '/workspaces/ws_main/auditLogs/log_001',
    auth: { uid: 'uid_owner', email: 'divinedesignplastering@gmail.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unauthorized list scraping of workspace records',
    pillar: 'Pillar 8 — Secure List Queries',
    operation: 'list',
    path: '/workspaces/ws_main/records',
    auth: { uid: 'uid_outsider', email: 'outsider@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
