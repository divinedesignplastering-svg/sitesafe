import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  CheckCircle2,
  Contrast,
  Menu,
  Moon,
  Plus,
  ShieldAlert,
  Sun,
  X,
} from 'lucide-react';
import { OverviewView } from './components/OverviewView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { Sidebar } from './components/Sidebar';
import type { LegalModalTab } from './components/LegalAndSupportModal';
import type { QrTargetMode } from './components/SiteQrCodeModal';

const BillingAndTeamView = lazy(() =>
  import('./components/BillingAndTeamView').then((m) => ({ default: m.BillingAndTeamView }))
);
const BrandingSettingsView = lazy(() =>
  import('./components/BrandingSettingsView').then((m) => ({ default: m.BrandingSettingsView }))
);
const ComplianceHubView = lazy(() =>
  import('./components/ComplianceHubView').then((m) => ({ default: m.ComplianceHubView }))
);
const LandingPageView = lazy(() =>
  import('./components/LandingPageView').then((m) => ({ default: m.LandingPageView }))
);
const LegalAndSupportModal = lazy(() =>
  import('./components/LegalAndSupportModal').then((m) => ({ default: m.LegalAndSupportModal }))
);
const OnboardingWizardModal = lazy(() =>
  import('./components/OnboardingWizardModal').then((m) => ({ default: m.OnboardingWizardModal }))
);
const HazardsView = lazy(() =>
  import('./components/HazardsView').then((m) => ({ default: m.HazardsView }))
);
const HrAuditView = lazy(() =>
  import('./components/HrAuditView').then((m) => ({ default: m.HrAuditView }))
);
const IncidentsView = lazy(() =>
  import('./components/IncidentsView').then((m) => ({ default: m.IncidentsView }))
);
const InspectionsView = lazy(() =>
  import('./components/InspectionsView').then((m) => ({ default: m.InspectionsView }))
);
const MobileSignOnView = lazy(() =>
  import('./components/MobileSignOnView').then((m) => ({ default: m.MobileSignOnView }))
);
const SdsView = lazy(() =>
  import('./components/SdsView').then((m) => ({ default: m.SdsView }))
);
const SiteInductionsView = lazy(() =>
  import('./components/SiteInductionsView').then((m) => ({ default: m.SiteInductionsView }))
);
const SiteRegisterView = lazy(() =>
  import('./components/SiteRegisterView').then((m) => ({ default: m.SiteRegisterView }))
);
const SwmsView = lazy(() =>
  import('./components/SwmsView').then((m) => ({ default: m.SwmsView }))
);
const ToolboxTalksView = lazy(() =>
  import('./components/ToolboxTalksView').then((m) => ({ default: m.ToolboxTalksView }))
);

const ViewLoadingSkeleton: React.FC = () => (
  <div className="space-y-6" role="status" aria-label="Loading workspace view">
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <div className="space-y-2">
        <div className="h-3 w-36 rounded bg-slate-200" />
        <div className="h-7 w-72 rounded bg-slate-200" />
        <div className="h-4 w-96 max-w-full rounded bg-slate-100" />
      </div>
      <div className="flex items-center gap-2">
        <div className="h-9 w-28 rounded-md bg-slate-200" />
        <div className="h-9 w-28 rounded-md bg-slate-200" />
      </div>
    </div>
    <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
      <div className="p-5 flex items-center justify-between gap-4">
        <div className="h-4 w-48 rounded bg-slate-200" />
        <div className="h-4 w-24 rounded bg-slate-100" />
      </div>
      <div className="p-5 space-y-3">
        <div className="h-10 w-full rounded bg-slate-100" />
        <div className="h-10 w-full rounded bg-slate-100" />
        <div className="h-10 w-full rounded bg-slate-100" />
      </div>
    </div>
  </div>
);
import {
  DEFAULT_BRANDING,
  DEFAULT_PLACEHOLDER_LOGO_URL,
  INITIAL_OHS_STORE,
} from './data/seedData';
import {
  CloudOhsRecordDoc,
  CloudRecordType,
  CloudWorkspaceContext,
  addWorkspaceMember,
  appendCloudHrAuditLog,
  auth,
  createWorkspaceInvite,
  deleteCloudRecord,
  ensureUserProfileAndWorkspace,
  removeWorkspaceMember,
  revokeWorkspaceInvite,
  signInWithGoogle,
  signOutUser,
  subscribeToWorkspaceAuditLogs,
  subscribeToWorkspaceInvites,
  subscribeToWorkspaceMembers,
  subscribeToWorkspaceRecords,
  upsertCloudRecord,
} from './firebase';
import {
  AustralianJurisdiction,
  ChecklistDraft,
  CompanyBranding,
  CorrectiveActionItem,
  EmergencyPlan,
  FloorPlanMarker,
  HazardItem,
  HrAuditLogEntry,
  HrRecordAuditMeta,
  IncidentReport,
  InspectionRecord,
  InspectionTemplate,
  NavSection,
  OhsStore,
  SdsDocument,
  Site,
  SiteInductionRecord,
  SwmsDocument,
  ThemeMode,
  ToolboxTalkRecord,
  UserRole,
  WorkerSignOn,
  WorkspaceInvite,
  WorkspaceMemberInfo,
} from './types/ohs';
import { collectWorkspaceExpiryAlerts } from './utils/expiryHelpers';
import { scanWorkspaceForHrAudit } from './utils/hrAuditHelpers';
import {
  createCleanWorkspaceStore,
  createSiteRecord,
  downloadJson,
  generateId,
} from './utils/ohsHelpers';
import {
  evaluatePlanQuota,
  getDefaultTrialSubscription,
  getPlanDefinition,
} from './utils/subscriptionPlans';
import {
  AUSTRALIAN_JURISDICTIONS,
  JURISDICTION_CODES,
  PCBU_WHS_DISCLAIMER,
  getJurisdictionProfile,
} from './utils/whsCompliance';

const STORAGE_KEY = 'siteguard_ohs_store_v2';
const WORKSPACE_STORAGE_KEY = 'siteguard_active_workspace_id';
const THEME_STORAGE_KEY = 'siteguard_theme_mode';

const SECTION_LABELS: Record<NavSection, string> = {
  overview: 'Site Overview',
  swms: 'SWMS & SOPs',
  sds: 'Safety Data Sheets',
  inspections: 'Daily Checklists',
  toolbox: 'Toolbox Talks & Pre-Start',
  incidents: 'Incident Reporting',
  hazards: 'Hazard Register',
  actions: 'Actions & Analytics',
  inductions: 'Digital Site Inductions',
  register: 'Sign-On & Emergency',
  'hr-audit': 'HR Audit & Remote',
  branding: 'Branding & PDF Design',
  billing: 'Plan, Billing & Team',
};

function loadInitialStore(): OhsStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('siteguard_ohs_store_v1');
    if (!raw) return INITIAL_OHS_STORE;
    const parsed = JSON.parse(raw) as Partial<OhsStore>;
    if (parsed && Array.isArray(parsed.sites) && parsed.sites.length > 0) {
      const mergedBranding: CompanyBranding = {
        ...DEFAULT_BRANDING,
        ...(parsed.branding ?? {}),
      };
      if (
        !mergedBranding.logoDataUrl &&
        mergedBranding.companyName === DEFAULT_BRANDING.companyName
      ) {
        mergedBranding.logoDataUrl = DEFAULT_PLACEHOLDER_LOGO_URL;
      }

      return {
        ...INITIAL_OHS_STORE,
        ...parsed,
        sites: parsed.sites.map((s) => ({
          ...s,
          jurisdiction: s.jurisdiction ?? 'NSW',
        })),
        branding: mergedBranding,
        customTemplates: Array.isArray(parsed.customTemplates) ? parsed.customTemplates : [],
        checklistDrafts: Array.isArray(parsed.checklistDrafts) ? parsed.checklistDrafts : [],
        sdsList:
          Array.isArray(parsed.sdsList) && parsed.sdsList.length > 0
            ? parsed.sdsList
            : INITIAL_OHS_STORE.sdsList,
        inspections: Array.isArray(parsed.inspections)
          ? parsed.inspections.map((i) => ({
              ...i,
              assessmentType: i.assessmentType ?? 'site',
            }))
          : INITIAL_OHS_STORE.inspections,
        swms: Array.isArray(parsed.swms)
          ? parsed.swms.map((s) => ({
              ...s,
              principalContractor: s.principalContractor ?? 'Principal Contractor',
              legislationRef: s.legislationRef ?? 'WHS Act & Regulations',
            }))
          : INITIAL_OHS_STORE.swms,
        floorPlanMarkers: Array.isArray(parsed.floorPlanMarkers)
          ? parsed.floorPlanMarkers
          : INITIAL_OHS_STORE.floorPlanMarkers,
        inductions:
          Array.isArray(parsed.inductions) && parsed.inductions.length > 0
            ? parsed.inductions
            : INITIAL_OHS_STORE.inductions,
        toolboxTalks:
          Array.isArray(parsed.toolboxTalks) && parsed.toolboxTalks.length > 0
            ? parsed.toolboxTalks
            : INITIAL_OHS_STORE.toolboxTalks,
        correctiveActions:
          Array.isArray(parsed.correctiveActions) && parsed.correctiveActions.length > 0
            ? parsed.correctiveActions
            : INITIAL_OHS_STORE.correctiveActions,
        floorPlanImages:
          parsed.floorPlanImages && typeof parsed.floorPlanImages === 'object'
            ? parsed.floorPlanImages
            : {},
        hrAuditMeta:
          parsed.hrAuditMeta && typeof parsed.hrAuditMeta === 'object' ? parsed.hrAuditMeta : {},
        hrAuditLogs: Array.isArray(parsed.hrAuditLogs) ? parsed.hrAuditLogs : [],
      };
    }
    return INITIAL_OHS_STORE;
  } catch {
    return INITIAL_OHS_STORE;
  }
}

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'outdoor' || saved === 'dark' || saved === 'standard') {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'standard';
}

function mergeById<T extends { id: string }>(localItems: T[], incoming: T[]): T[] {
  if (incoming.length === 0) return localItems;
  const map = new Map<string, T>();
  for (const item of localItems) {
    map.set(item.id, item);
  }
  for (const item of incoming) {
    if (item && typeof item.id === 'string') {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

export default function App() {
  const [store, setStore] = useState<OhsStore>(loadInitialStore);
  const storeRef = useRef(store);
  storeRef.current = store;

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileSignOnMode, setMobileSignOnMode] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>(loadInitialTheme);

  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [showCreateIncident, setShowCreateIncident] = useState(false);
  const [selectedHazardId, setSelectedHazardId] = useState<string | null>(null);
  const [showCreateHazard, setShowCreateHazard] = useState(false);

  const [showNewSiteModal, setShowNewSiteModal] = useState(false);
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteCode, setNewSiteCode] = useState('');
  const [newSiteAddress, setNewSiteAddress] = useState('');
  const [newSiteContractor, setNewSiteContractor] = useState('');
  const [newSiteSupervisor, setNewSiteSupervisor] = useState('Callum Reid');
  const [newSiteJurisdiction, setNewSiteJurisdiction] = useState<AustralianJurisdiction>('NSW');

  const [toast, setToast] = useState<string | null>(null);
  const [showStorefront, setShowStorefront] = useState(false);
  const [showOnboardingWizard, setShowOnboardingWizard] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalModalTab | null>(null);

  // Firebase Auth & Cloud Firestore Sync State
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [cloudCtx, setCloudCtx] = useState<CloudWorkspaceContext | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMemberInfo[]>([]);
  const [workspaceInvites, setWorkspaceInvites] = useState<WorkspaceInvite[]>([]);

  const notify = useCallback((message: string) => setToast(message), []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // Ignore storage write error
    }
  }, [themeMode]);

  const storageWarnedRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      storageWarnedRef.current = false;
    } catch {
      if (!storageWarnedRef.current) {
        storageWarnedRef.current = true;
        setToast(
          'Local browser storage is full — export a JSON backup in Business Branding or sign in for Cloud Sync.'
        );
      }
    }
  }, [store]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (showNewSiteModal) setShowNewSiteModal(false);
      if (mobileNavOpen) setMobileNavOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showNewSiteModal, mobileNavOpen]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Handle Site-Specific QR Code Deep Links (?mode=mobile-signon&site=<siteId> or ?mode=induction&site=<siteId>)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const requestedSiteId = params.get('site');
    const requestedCode = params.get('code');

    if (requestedSiteId || requestedCode) {
      const matched = storeRef.current.sites.find(
        (s) =>
          (requestedSiteId && s.id === requestedSiteId) ||
          (requestedCode && s.projectCode.toLowerCase() === requestedCode.toLowerCase())
      );
      if (matched) {
        setStore((prev) => ({ ...prev, activeSiteId: matched.id }));
      }
    }

    if (mode === 'mobile-signon') {
      setMobileSignOnMode(true);
    } else if (mode === 'induction') {
      setMobileSignOnMode(false);
      setActiveSection('inductions');
    }

    const viewParam = params.get('view');
    if (viewParam === 'landing' || viewParam === 'pricing') {
      setShowStorefront(true);
    }

    const billingStatus = params.get('billing');
    const billedPlan = params.get('plan');
    if (billingStatus === 'success') {
      setActiveSection('billing');
      if (billedPlan === 'starter' || billedPlan === 'contractor' || billedPlan === 'builder') {
        const planDef = getPlanDefinition(billedPlan);
        setStore((prev) => ({
          ...prev,
          subscription: {
            ...(prev.subscription ?? getDefaultTrialSubscription()),
            planTier: billedPlan,
            status: 'active',
            maxActiveSites: planDef.maxActiveSites,
            maxTeamMembers: planDef.maxTeamMembers,
          },
        }));
      }
      setToast('Subscription checkout completed. Thank you for upgrading SiteGuard OHS.');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (billingStatus === 'canceled') {
      setActiveSection('billing');
      setToast('Checkout cancelled — your current workspace plan remains unchanged.');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (billingStatus === 'portal_return') {
      setActiveSection('billing');
      window.history.replaceState({}, '', window.location.pathname);
    }

    const inviteWorkspace = params.get('workspace');
    const inviteToken = params.get('invite');
    if (inviteWorkspace && inviteToken) {
      setActiveSection('billing');
      setToast(
        `Workspace invitation detected (${inviteWorkspace}). Sign in with Google using the invited email address to join.`
      );
    }
  }, []);

  // Monitor Firebase Authentication State
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setCloudCtx(null);
        setWorkspaceMembers([]);
        setAuthLoading(false);
        return;
      }

      setAuthLoading(true);
      const savedWorkspaceId = localStorage.getItem(WORKSPACE_STORAGE_KEY) || undefined;
      try {
        const ctx = await ensureUserProfileAndWorkspace(
          user,
          storeRef.current.branding.companyName,
          savedWorkspaceId
        );
        setCloudCtx(ctx);
        localStorage.setItem(WORKSPACE_STORAGE_KEY, ctx.workspaceId);
      } catch {
        // If a previously saved shared workspace ID is no longer accessible, fall back to user's own workspace
        if (savedWorkspaceId) {
          localStorage.removeItem(WORKSPACE_STORAGE_KEY);
          try {
            const fallbackCtx = await ensureUserProfileAndWorkspace(
              user,
              storeRef.current.branding.companyName
            );
            setCloudCtx(fallbackCtx);
            localStorage.setItem(WORKSPACE_STORAGE_KEY, fallbackCtx.workspaceId);
          } catch {
            notify('Signed in, but could not initialize cloud workspace.');
          }
        } else {
          notify('Signed in, but could not initialize cloud workspace.');
        }
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsubscribe();
  }, [notify]);

  // Subscribe to Cloud Firestore Records, Audit Logs & Members
  useEffect(() => {
    if (!authUser || !cloudCtx) return;

    const unsubRecords = subscribeToWorkspaceRecords(
      cloudCtx.workspaceId,
      authUser.uid,
      (cloudDocs: CloudOhsRecordDoc[]) => {
        if (cloudDocs.length === 0) return;

        setStore((prev) => {
          const incomingSites: Site[] = [];
          const incomingIncidents: IncidentReport[] = [];
          const incomingHazards: HazardItem[] = [];
          const incomingInspections: InspectionRecord[] = [];
          const incomingSwms: SwmsDocument[] = [];
          const incomingSds: SdsDocument[] = [];
          const incomingInductions: SiteInductionRecord[] = [];
          const incomingSignOns: WorkerSignOn[] = [];
          const incomingMarkers: FloorPlanMarker[] = [];
          const incomingTemplates: InspectionTemplate[] = [];
          const incomingToolboxTalks: ToolboxTalkRecord[] = [];
          const incomingCorrectiveActions: CorrectiveActionItem[] = [];
          let incomingBranding: CompanyBranding | null = null;
          const nextAuditMeta: Record<string, HrRecordAuditMeta> = { ...prev.hrAuditMeta };

          for (const rec of cloudDocs) {
            const payload = rec.payload as Record<string, unknown> | undefined;
            if (!payload) continue;

            const auditKey = rec.recordType === 'site' ? `emg-${rec.siteId}` : rec.id;
            nextAuditMeta[auditKey] = {
              hrAuditStatus: rec.hrAuditStatus,
              hrAuditNotes: rec.hrAuditNotes ?? '',
              hrReviewedBy: rec.hrReviewedBy ?? '',
              hrReviewedAt: rec.hrReviewedAt ?? '',
              updatedBy: rec.updatedBy ?? '',
              updatedByRole: rec.updatedByRole ?? 'supervisor',
            };

            switch (rec.recordType) {
              case 'site':
                incomingSites.push(payload as unknown as Site);
                break;
              case 'incident':
                incomingIncidents.push(payload as unknown as IncidentReport);
                break;
              case 'hazard':
                incomingHazards.push(payload as unknown as HazardItem);
                break;
              case 'inspection':
                incomingInspections.push(payload as unknown as InspectionRecord);
                break;
              case 'swms':
                incomingSwms.push(payload as unknown as SwmsDocument);
                break;
              case 'sds':
                incomingSds.push(payload as unknown as SdsDocument);
                break;
              case 'induction':
                incomingInductions.push(payload as unknown as SiteInductionRecord);
                break;
              case 'signOn':
                incomingSignOns.push(payload as unknown as WorkerSignOn);
                break;
              case 'floorPlanMarker':
                incomingMarkers.push(payload as unknown as FloorPlanMarker);
                break;
              case 'customTemplate':
                incomingTemplates.push(payload as unknown as InspectionTemplate);
                break;
              case 'toolboxTalk':
                incomingToolboxTalks.push(payload as unknown as ToolboxTalkRecord);
                break;
              case 'correctiveAction':
                incomingCorrectiveActions.push(payload as unknown as CorrectiveActionItem);
                break;
              case 'branding':
                incomingBranding = {
                  ...DEFAULT_BRANDING,
                  ...(payload as unknown as Partial<CompanyBranding>),
                };
                break;
              default:
                break;
            }
          }

          return {
            ...prev,
            sites: mergeById(prev.sites, incomingSites),
            incidents: mergeById(prev.incidents, incomingIncidents),
            hazards: mergeById(prev.hazards, incomingHazards),
            inspections: mergeById(prev.inspections, incomingInspections),
            swms: mergeById(prev.swms, incomingSwms),
            sdsList: mergeById(prev.sdsList, incomingSds),
            inductions: mergeById(prev.inductions, incomingInductions),
            signOns: mergeById(prev.signOns, incomingSignOns),
            floorPlanMarkers: mergeById(prev.floorPlanMarkers, incomingMarkers),
            customTemplates: mergeById(prev.customTemplates, incomingTemplates),
            toolboxTalks: mergeById(prev.toolboxTalks, incomingToolboxTalks),
            correctiveActions: mergeById(prev.correctiveActions, incomingCorrectiveActions),
            branding: incomingBranding ?? prev.branding,
            hrAuditMeta: nextAuditMeta,
          };
        });
      }
    );

    const unsubLogs = subscribeToWorkspaceAuditLogs(
      cloudCtx.workspaceId,
      authUser.uid,
      (cloudLogs: HrAuditLogEntry[]) => {
        if (cloudLogs.length === 0) return;
        setStore((prev) => {
          const merged = mergeById(prev.hrAuditLogs, cloudLogs).sort((a, b) =>
            b.timestamp.localeCompare(a.timestamp)
          );
          return { ...prev, hrAuditLogs: merged };
        });
      }
    );

    let unsubMembers: (() => void) | null = null;
    let unsubInvites: (() => void) | null = null;
    if (cloudCtx.ownerId === authUser.uid) {
      unsubMembers = subscribeToWorkspaceMembers(
        cloudCtx.workspaceId,
        cloudCtx.ownerId,
        (members) => setWorkspaceMembers(members)
      );
      unsubInvites = subscribeToWorkspaceInvites(
        cloudCtx.workspaceId,
        cloudCtx.ownerId,
        (invites) => setWorkspaceInvites(invites)
      );
    } else {
      setWorkspaceMembers([]);
      setWorkspaceInvites([]);
    }

    return () => {
      unsubRecords();
      unsubLogs();
      if (unsubMembers) unsubMembers();
      if (unsubInvites) unsubInvites();
    };
  }, [authUser, cloudCtx]);

  const actorDisplayName =
    authUser?.displayName || authUser?.email || store.sites[0]?.siteSupervisor || 'Site User';

  const syncSingleRecord = useCallback(
    (params: {
      recordId: string;
      recordType: CloudRecordType;
      siteId: string;
      title: string;
      status: string;
      payload: unknown;
      missingFieldsCount?: number;
      auditMeta?: HrRecordAuditMeta;
    }) => {
      if (!authUser || !cloudCtx) return;
      void upsertCloudRecord({
        ctx: cloudCtx,
        recordId: params.recordId,
        recordType: params.recordType,
        siteId: params.siteId,
        title: params.title,
        status: params.status,
        payload: params.payload as Record<string, unknown>,
        missingFieldsCount: params.missingFieldsCount ?? 0,
        auditMeta: params.auditMeta,
        actorName: actorDisplayName,
      }).catch(() => {
        // Non-blocking background cloud sync; localStorage preserves immediate state
      });
    },
    [authUser, cloudCtx, actorDisplayName]
  );

  const handleSignInGoogle = async () => {
    try {
      const user = await signInWithGoogle();
      notify(`Signed in remotely as ${user.displayName || user.email}`);
    } catch (error) {
      const message =
        error instanceof Error && error.message.includes('popup-closed-by-user')
          ? 'Sign-in cancelled.'
          : 'Google sign-in failed. Please allow popups and try again.';
      notify(message);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      notify('Signed out of remote HR cloud session.');
    } catch {
      notify('Could not complete sign out. Please try again.');
    }
  };

  const handleSyncAllToCloud = async () => {
    if (!authUser || !cloudCtx) {
      notify('Sign in with Google first to sync records to Cloud Firestore.');
      return;
    }

    setCloudSyncing(true);
    try {
      const current = storeRef.current;
      const auditItems = scanWorkspaceForHrAudit(current);
      const missingCountByKey = new Map(auditItems.map((item) => [item.id, item.missingFields.length]));

      const tasks: Promise<void>[] = [];

      for (const site of current.sites) {
        const key = `emg-${site.id}`;
        tasks.push(
          upsertCloudRecord({
            ctx: cloudCtx,
            recordId: site.id,
            recordType: 'site',
            siteId: site.id,
            title: site.name,
            status: site.status,
            payload: site as unknown as Record<string, unknown>,
            missingFieldsCount: missingCountByKey.get(key) ?? 0,
            auditMeta: current.hrAuditMeta[key],
            actorName: actorDisplayName,
          })
        );
      }

      for (const inc of current.incidents) {
        tasks.push(
          upsertCloudRecord({
            ctx: cloudCtx,
            recordId: inc.id,
            recordType: 'incident',
            siteId: inc.siteId,
            title: inc.title,
            status: inc.status,
            payload: inc as unknown as Record<string, unknown>,
            missingFieldsCount: missingCountByKey.get(inc.id) ?? 0,
            auditMeta: current.hrAuditMeta[inc.id],
            actorName: actorDisplayName,
          })
        );
      }

      for (const haz of current.hazards) {
        tasks.push(
          upsertCloudRecord({
            ctx: cloudCtx,
            recordId: haz.id,
            recordType: 'hazard',
            siteId: haz.siteId,
            title: haz.title,
            status: haz.status,
            payload: haz as unknown as Record<string, unknown>,
            missingFieldsCount: missingCountByKey.get(haz.id) ?? 0,
            auditMeta: current.hrAuditMeta[haz.id],
            actorName: actorDisplayName,
          })
        );
      }

      for (const insp of current.inspections) {
        tasks.push(
          upsertCloudRecord({
            ctx: cloudCtx,
            recordId: insp.id,
            recordType: 'inspection',
            siteId: insp.siteId,
            title: insp.templateName,
            status: insp.failedCount > 0 ? 'Actions Open' : 'Compliant',
            payload: insp as unknown as Record<string, unknown>,
            missingFieldsCount: missingCountByKey.get(insp.id) ?? 0,
            auditMeta: current.hrAuditMeta[insp.id],
            actorName: actorDisplayName,
          })
        );
      }

      for (const docItem of current.swms) {
        tasks.push(
          upsertCloudRecord({
            ctx: cloudCtx,
            recordId: docItem.id,
            recordType: 'swms',
            siteId: docItem.siteId,
            title: docItem.title,
            status: docItem.status,
            payload: docItem as unknown as Record<string, unknown>,
            missingFieldsCount: missingCountByKey.get(docItem.id) ?? 0,
            auditMeta: current.hrAuditMeta[docItem.id],
            actorName: actorDisplayName,
          })
        );
      }

      for (const sds of current.sdsList) {
        tasks.push(
          upsertCloudRecord({
            ctx: cloudCtx,
            recordId: sds.id,
            recordType: 'sds',
            siteId: sds.siteId,
            title: sds.productName,
            status: sds.status,
            payload: sds as unknown as Record<string, unknown>,
            missingFieldsCount: missingCountByKey.get(sds.id) ?? 0,
            auditMeta: current.hrAuditMeta[sds.id],
            actorName: actorDisplayName,
          })
        );
      }

      for (const ind of current.inductions) {
        tasks.push(
          upsertCloudRecord({
            ctx: cloudCtx,
            recordId: ind.id,
            recordType: 'induction',
            siteId: ind.siteId,
            title: `${ind.workerName} — ${ind.inductionNumber}`,
            status: ind.status,
            payload: ind as unknown as Record<string, unknown>,
            missingFieldsCount: 0,
            actorName: actorDisplayName,
          })
        );
      }

      for (const signOn of current.signOns) {
        tasks.push(
          upsertCloudRecord({
            ctx: cloudCtx,
            recordId: signOn.id,
            recordType: 'signOn',
            siteId: signOn.siteId,
            title: `${signOn.workerName} (${signOn.company})`,
            status: signOn.signedOutAt ? 'Signed Out' : 'On Site',
            payload: signOn as unknown as Record<string, unknown>,
            missingFieldsCount: missingCountByKey.get(signOn.id) ?? 0,
            auditMeta: current.hrAuditMeta[signOn.id],
            actorName: actorDisplayName,
          })
        );
      }

      for (const marker of current.floorPlanMarkers) {
        tasks.push(
          upsertCloudRecord({
            ctx: cloudCtx,
            recordId: marker.id,
            recordType: 'floorPlanMarker',
            siteId: marker.siteId,
            title: marker.label,
            status: marker.type,
            payload: marker as unknown as Record<string, unknown>,
            missingFieldsCount: 0,
            actorName: actorDisplayName,
          })
        );
      }

      for (const tpl of current.customTemplates) {
        tasks.push(
          upsertCloudRecord({
            ctx: cloudCtx,
            recordId: tpl.id,
            recordType: 'customTemplate',
            siteId: 'global',
            title: tpl.name,
            status: tpl.assessmentType,
            payload: tpl as unknown as Record<string, unknown>,
            missingFieldsCount: 0,
            actorName: actorDisplayName,
          })
        );
      }

      for (const talk of current.toolboxTalks) {
        tasks.push(
          upsertCloudRecord({
            ctx: cloudCtx,
            recordId: talk.id,
            recordType: 'toolboxTalk',
            siteId: talk.siteId,
            title: `${talk.referenceCode} — ${talk.topic}`,
            status: `${talk.attendees.length} Signed`,
            payload: talk as unknown as Record<string, unknown>,
            missingFieldsCount: 0,
            actorName: actorDisplayName,
          })
        );
      }

      for (const action of current.correctiveActions) {
        tasks.push(
          upsertCloudRecord({
            ctx: cloudCtx,
            recordId: action.id,
            recordType: 'correctiveAction',
            siteId: action.siteId,
            title: `${action.referenceCode} — ${action.title}`,
            status: action.status,
            payload: action as unknown as Record<string, unknown>,
            missingFieldsCount: 0,
            actorName: actorDisplayName,
          })
        );
      }

      tasks.push(
        upsertCloudRecord({
          ctx: cloudCtx,
          recordId: 'company_branding',
          recordType: 'branding',
          siteId: 'global',
          title: current.branding.companyName,
          status: 'Active',
          payload: current.branding as unknown as Record<string, unknown>,
          missingFieldsCount: 0,
          actorName: actorDisplayName,
        })
      );

      await Promise.all(tasks);
      notify(`Synced ${tasks.length} compliance records to Cloud Firestore.`);
    } catch {
      notify('Cloud sync encountered an error. Check workspace permissions and retry.');
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleSwitchWorkspace = async (workspaceId: string) => {
    if (!authUser) return;
    const trimmed = workspaceId.trim();
    if (!trimmed) return;
    setCloudSyncing(true);
    try {
      const ctx = await ensureUserProfileAndWorkspace(
        authUser,
        storeRef.current.branding.companyName,
        trimmed
      );
      setCloudCtx(ctx);
      localStorage.setItem(WORKSPACE_STORAGE_KEY, ctx.workspaceId);
      notify(`Connected to cloud workspace ${ctx.workspaceId}.`);
    } catch {
      notify('Unable to join that workspace. Ask the workspace owner to authorize your User UID first.');
    } finally {
      setCloudSyncing(false);
    }
  };

  const handleAddRemoteMember = async (
    memberUid: string,
    email: string,
    displayName: string,
    role: UserRole
  ) => {
    if (!authUser || !cloudCtx) return;
    try {
      const nextAuthorized = await addWorkspaceMember({
        ctx: cloudCtx,
        memberUid,
        email,
        displayName,
        role,
        addedByUid: authUser.uid,
      });
      setCloudCtx((prev) => (prev ? { ...prev, authorizedUids: nextAuthorized } : prev));
      notify(`Authorized ${displayName || email} for remote workspace access.`);
    } catch {
      notify('Failed to authorize remote member. Only workspace owners can manage access.');
    }
  };

  const handleRemoveRemoteMember = async (memberUid: string) => {
    if (!authUser || !cloudCtx) return;
    try {
      const nextAuthorized = await removeWorkspaceMember({
        ctx: cloudCtx,
        memberUid,
      });
      setCloudCtx((prev) => (prev ? { ...prev, authorizedUids: nextAuthorized } : prev));
      notify('Revoked remote workspace member access.');
    } catch {
      notify('Failed to remove remote member.');
    }
  };

  const handleCreateTeamInvite = async (input: {
    email: string;
    displayName: string;
    role: UserRole;
  }) => {
    const inviteId = generateId('inv');
    if (authUser && cloudCtx) {
      try {
        await createWorkspaceInvite({
          ctx: cloudCtx,
          inviteId,
          email: input.email,
          displayName: input.displayName,
          role: input.role,
          invitedByUid: authUser.uid,
        });
        notify(`Created workspace invite for ${input.email}. Copy and share the invite link.`);
      } catch {
        notify('Could not create cloud invite. Only workspace owners or HR auditors can invite members.');
      }
      return;
    }

    const localInvite: WorkspaceInvite = {
      id: inviteId,
      workspaceId: 'local-workspace',
      email: input.email,
      displayName: input.displayName,
      role: input.role,
      status: 'pending',
      invitedBy: 'local-owner',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    };
    setWorkspaceInvites((prev) => [localInvite, ...prev]);
    notify(`Created local invite for ${input.email}. Sign in with Google to enforce cloud workspace invites.`);
  };

  const handleRevokeTeamInvite = async (inviteId: string) => {
    if (authUser && cloudCtx) {
      try {
        await revokeWorkspaceInvite(cloudCtx.workspaceId, inviteId);
        notify('Revoked workspace invitation.');
      } catch {
        notify('Could not revoke cloud invitation.');
      }
      return;
    }
    setWorkspaceInvites((prev) =>
      prev.map((inv) => (inv.id === inviteId ? { ...inv, status: 'revoked' } : inv))
    );
    notify('Revoked workspace invitation.');
  };

  const handleCompleteOnboarding = (payload: { branding: CompanyBranding; initialSite: Site }) => {
    const clean = createCleanWorkspaceStore(payload.branding, {
      name: payload.initialSite.name,
      address: payload.initialSite.address,
      jurisdiction: payload.initialSite.jurisdiction,
    });
    const nextStore: OhsStore = {
      ...clean,
      sites: [payload.initialSite],
      activeSiteId: payload.initialSite.id,
      subscription: store.subscription ?? getDefaultTrialSubscription(),
      onboardingCompleted: true,
    };
    setStore(nextStore);
    setShowOnboardingWizard(false);
    setShowStorefront(false);
    setActiveSection('overview');

    syncSingleRecord({
      recordId: 'company_branding',
      recordType: 'branding',
      siteId: 'global',
      title: payload.branding.companyName,
      status: 'Active',
      payload: payload.branding,
    });
    syncSingleRecord({
      recordId: payload.initialSite.id,
      recordType: 'site',
      siteId: payload.initialSite.id,
      title: payload.initialSite.name,
      status: payload.initialSite.status,
      payload: payload.initialSite,
    });
    notify(`Launched clean production workspace for ${payload.branding.companyName}.`);
  };

  const activeSite = store.sites.find((s) => s.id === store.activeSiteId) ?? store.sites[0];

  const siteIncidents = store.incidents.filter((i) => i.siteId === activeSite.id);
  const siteHazards = store.hazards.filter((h) => h.siteId === activeSite.id);
  const siteInspections = store.inspections.filter((i) => i.siteId === activeSite.id);
  const siteChecklistDrafts = store.checklistDrafts.filter((d) => d.siteId === activeSite.id);
  const siteSwms = store.swms.filter((s) => s.siteId === activeSite.id);
  const siteSds = store.sdsList.filter((s) => s.siteId === activeSite.id);
  const siteInductions = store.inductions.filter((ind) => ind.siteId === activeSite.id);
  const siteSignOns = store.signOns.filter((s) => s.siteId === activeSite.id);
  const siteToolboxTalks = store.toolboxTalks.filter((t) => t.siteId === activeSite.id);
  const siteFloorPlanMarkers = store.floorPlanMarkers.filter((m) => m.siteId === activeSite.id);
  const siteFloorPlanImageUrl = store.floorPlanImages[activeSite.id] ?? null;

  const workspaceExpiryAlerts = useMemo(() => collectWorkspaceExpiryAlerts(store), [store]);

  const openActionsCount = useMemo(
    () => store.correctiveActions.filter((a) => a.status !== 'Verified Closed').length,
    [store.correctiveActions]
  );

  const missingAuditDataCount = useMemo(
    () => scanWorkspaceForHrAudit(store).filter((item) => item.missingFields.length > 0).length,
    [store]
  );

  const handleSelectSite = (siteId: string) => {
    setStore((prev) => ({ ...prev, activeSiteId: siteId }));
    setSelectedIncidentId(null);
    setSelectedHazardId(null);
  };

  const handleSaveBranding = (branding: CompanyBranding) => {
    setStore((prev) => ({ ...prev, branding }));
    syncSingleRecord({
      recordId: 'company_branding',
      recordType: 'branding',
      siteId: 'global',
      title: branding.companyName,
      status: 'Active',
      payload: branding,
    });
  };

  const siteQuota = useMemo(
    () =>
      evaluatePlanQuota(store.subscription, {
        activeSitesCount: store.sites.length,
        teamMembersCount: Math.max(1, workspaceMembers.length),
      }),
    [store.subscription, store.sites.length, workspaceMembers.length]
  );

  const handleCreateSite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteQuota.canCreateSite) {
      notify(
        `Active site limit (${siteQuota.sitesLimit}) reached for your current plan. Upgrade in Plan, Billing & Team.`
      );
      return;
    }
    if (!newSiteName.trim() || !newSiteAddress.trim()) return;
    const created = createSiteRecord({
      name: newSiteName,
      address: newSiteAddress,
      projectCode: newSiteCode,
      jurisdiction: newSiteJurisdiction,
      principalContractor: newSiteContractor,
      siteSupervisor: newSiteSupervisor,
      existingSiteCount: store.sites.length,
    });
    setStore((prev) => ({
      ...prev,
      sites: [...prev.sites, created],
      activeSiteId: created.id,
    }));
    syncSingleRecord({
      recordId: created.id,
      recordType: 'site',
      siteId: created.id,
      title: created.name,
      status: created.status,
      payload: created,
      missingFieldsCount: 3,
    });
    setNewSiteName('');
    setNewSiteCode('');
    setNewSiteAddress('');
    setNewSiteContractor('');
    setNewSiteJurisdiction('NSW');
    setShowNewSiteModal(false);
    notify(`Created active site: ${created.name} (${created.jurisdiction})`);
  };

  const handleChangeSiteJurisdiction = (
    siteId: string,
    jurisdiction: AustralianJurisdiction
  ) => {
    const profile = getJurisdictionProfile(jurisdiction);
    let updatedSite: Site | null = null;
    setStore((prev) => ({
      ...prev,
      sites: prev.sites.map((s) => {
        if (s.id === siteId) {
          updatedSite = {
            ...s,
            jurisdiction,
            emergencyPlan: {
              ...s.emergencyPlan,
              regulatorHotline: `${profile.regulatorName} — ${profile.regulatorHotline}`,
            },
          };
          return updatedSite;
        }
        return s;
      }),
    }));
    if (updatedSite) {
      const siteObj = updatedSite as Site;
      syncSingleRecord({
        recordId: siteObj.id,
        recordType: 'site',
        siteId: siteObj.id,
        title: siteObj.name,
        status: siteObj.status,
        payload: siteObj,
        auditMeta: storeRef.current.hrAuditMeta[`emg-${siteObj.id}`],
      });
      notify(
        `Updated WHS jurisdiction to ${profile.code} (${profile.regulatorName} · ${profile.regulatorHotline}).`
      );
    }
  };

  const handleCreateIncident = (incident: IncidentReport) => {
    setStore((prev) => ({ ...prev, incidents: [incident, ...prev.incidents] }));
    syncSingleRecord({
      recordId: incident.id,
      recordType: 'incident',
      siteId: incident.siteId,
      title: incident.title,
      status: incident.status,
      payload: incident,
    });
  };

  const handleUpdateIncident = (updated: IncidentReport) => {
    setStore((prev) => ({
      ...prev,
      incidents: prev.incidents.map((inc) => (inc.id === updated.id ? updated : inc)),
    }));
    syncSingleRecord({
      recordId: updated.id,
      recordType: 'incident',
      siteId: updated.siteId,
      title: updated.title,
      status: updated.status,
      payload: updated,
      auditMeta: storeRef.current.hrAuditMeta[updated.id],
    });
  };

  const handleCreateHazard = (hazard: HazardItem) => {
    setStore((prev) => ({ ...prev, hazards: [hazard, ...prev.hazards] }));
    syncSingleRecord({
      recordId: hazard.id,
      recordType: 'hazard',
      siteId: hazard.siteId,
      title: hazard.title,
      status: hazard.status,
      payload: hazard,
    });
  };

  const handleUpdateHazard = (updated: HazardItem) => {
    setStore((prev) => ({
      ...prev,
      hazards: prev.hazards.map((h) => (h.id === updated.id ? updated : h)),
    }));
    syncSingleRecord({
      recordId: updated.id,
      recordType: 'hazard',
      siteId: updated.siteId,
      title: updated.title,
      status: updated.status,
      payload: updated,
      auditMeta: storeRef.current.hrAuditMeta[updated.id],
    });
  };

  const handleSaveInspection = (record: InspectionRecord) => {
    setStore((prev) => ({ ...prev, inspections: [record, ...prev.inspections] }));
    syncSingleRecord({
      recordId: record.id,
      recordType: 'inspection',
      siteId: record.siteId,
      title: record.templateName,
      status: record.failedCount > 0 ? 'Actions Open' : 'Compliant',
      payload: record,
    });
  };

  const handleUpdateInspection = (updated: InspectionRecord) => {
    setStore((prev) => ({
      ...prev,
      inspections: prev.inspections.map((i) => (i.id === updated.id ? updated : i)),
    }));
    syncSingleRecord({
      recordId: updated.id,
      recordType: 'inspection',
      siteId: updated.siteId,
      title: updated.templateName,
      status: updated.failedCount > 0 ? 'Actions Open' : 'Compliant',
      payload: updated,
      auditMeta: storeRef.current.hrAuditMeta[updated.id],
    });
  };

  const handleSaveCustomTemplate = (template: InspectionTemplate) => {
    setStore((prev) => ({
      ...prev,
      customTemplates: [template, ...prev.customTemplates],
    }));
    syncSingleRecord({
      recordId: template.id,
      recordType: 'customTemplate',
      siteId: 'global',
      title: template.name,
      status: template.assessmentType,
      payload: template,
    });
  };

  const handleSaveChecklistDraft = (draft: ChecklistDraft) => {
    setStore((prev) => {
      const exists = prev.checklistDrafts.some((d) => d.id === draft.id);
      return {
        ...prev,
        checklistDrafts: exists
          ? prev.checklistDrafts.map((d) => (d.id === draft.id ? draft : d))
          : [draft, ...prev.checklistDrafts],
      };
    });
  };

  const handleDeleteChecklistDraft = (draftId: string) => {
    setStore((prev) => ({
      ...prev,
      checklistDrafts: prev.checklistDrafts.filter((d) => d.id !== draftId),
    }));
  };

  const handleCreateSwms = (docItem: SwmsDocument) => {
    setStore((prev) => ({ ...prev, swms: [docItem, ...prev.swms] }));
    syncSingleRecord({
      recordId: docItem.id,
      recordType: 'swms',
      siteId: docItem.siteId,
      title: docItem.title,
      status: docItem.status,
      payload: docItem,
    });
  };

  const handleUpdateSwms = (updated: SwmsDocument) => {
    setStore((prev) => ({
      ...prev,
      swms: prev.swms.map((d) => (d.id === updated.id ? updated : d)),
    }));
    syncSingleRecord({
      recordId: updated.id,
      recordType: 'swms',
      siteId: updated.siteId,
      title: updated.title,
      status: updated.status,
      payload: updated,
      auditMeta: storeRef.current.hrAuditMeta[updated.id],
    });
  };

  const handleDeleteSwms = (id: string) => {
    setStore((prev) => ({
      ...prev,
      swms: prev.swms.filter((d) => d.id !== id),
    }));
    if (authUser && cloudCtx) {
      void deleteCloudRecord(cloudCtx.workspaceId, id).catch(() => {});
    }
  };

  const handleCreateSds = (docItem: SdsDocument) => {
    setStore((prev) => ({ ...prev, sdsList: [docItem, ...prev.sdsList] }));
    syncSingleRecord({
      recordId: docItem.id,
      recordType: 'sds',
      siteId: docItem.siteId,
      title: docItem.productName,
      status: docItem.status,
      payload: docItem,
    });
  };

  const handleUpdateSds = (updated: SdsDocument) => {
    setStore((prev) => ({
      ...prev,
      sdsList: prev.sdsList.map((d) => (d.id === updated.id ? updated : d)),
    }));
    syncSingleRecord({
      recordId: updated.id,
      recordType: 'sds',
      siteId: updated.siteId,
      title: updated.productName,
      status: updated.status,
      payload: updated,
      auditMeta: storeRef.current.hrAuditMeta[updated.id],
    });
  };

  const handleDeleteSds = (id: string) => {
    setStore((prev) => ({
      ...prev,
      sdsList: prev.sdsList.filter((d) => d.id !== id),
    }));
    if (authUser && cloudCtx) {
      void deleteCloudRecord(cloudCtx.workspaceId, id).catch(() => {});
    }
  };

  const handleCreateInduction = (record: SiteInductionRecord, alsoSignOn: boolean) => {
    let createdSignOn: WorkerSignOn | null = null;
    if (alsoSignOn) {
      createdSignOn = {
        id: generateId('sig'),
        siteId: record.siteId,
        workerName: record.workerName,
        company: record.company,
        trade: record.trade,
        inductionNumber: record.inductionNumber,
        phone: record.phone,
        signedInAt: record.completedAt,
        signedOutAt: null,
        inductionVerified: true,
      };
    }

    setStore((prev) => ({
      ...prev,
      inductions: [record, ...prev.inductions],
      signOns: createdSignOn ? [createdSignOn, ...prev.signOns] : prev.signOns,
    }));

    syncSingleRecord({
      recordId: record.id,
      recordType: 'induction',
      siteId: record.siteId,
      title: `${record.workerName} — ${record.inductionNumber}`,
      status: record.status,
      payload: record,
    });

    if (createdSignOn) {
      syncSingleRecord({
        recordId: createdSignOn.id,
        recordType: 'signOn',
        siteId: createdSignOn.siteId,
        title: `${createdSignOn.workerName} (${createdSignOn.company})`,
        status: 'On Site',
        payload: createdSignOn,
      });
    }
  };

  const handleUpdateInduction = (updated: SiteInductionRecord) => {
    setStore((prev) => ({
      ...prev,
      inductions: prev.inductions.map((ind) => (ind.id === updated.id ? updated : ind)),
    }));
    syncSingleRecord({
      recordId: updated.id,
      recordType: 'induction',
      siteId: updated.siteId,
      title: `${updated.workerName} — ${updated.inductionNumber}`,
      status: updated.status,
      payload: updated,
    });
  };

  const handleCreateToolboxTalk = (record: ToolboxTalkRecord) => {
    setStore((prev) => ({ ...prev, toolboxTalks: [record, ...prev.toolboxTalks] }));
    syncSingleRecord({
      recordId: record.id,
      recordType: 'toolboxTalk',
      siteId: record.siteId,
      title: `${record.referenceCode} — ${record.topic}`,
      status: `${record.attendees.length} Signed`,
      payload: record,
    });
  };

  const handleUpdateToolboxTalk = (updated: ToolboxTalkRecord) => {
    setStore((prev) => ({
      ...prev,
      toolboxTalks: prev.toolboxTalks.map((t) => (t.id === updated.id ? updated : t)),
    }));
    syncSingleRecord({
      recordId: updated.id,
      recordType: 'toolboxTalk',
      siteId: updated.siteId,
      title: `${updated.referenceCode} — ${updated.topic}`,
      status: `${updated.attendees.length} Signed`,
      payload: updated,
    });
  };

  const handleCreateCorrectiveAction = (item: CorrectiveActionItem) => {
    setStore((prev) => ({ ...prev, correctiveActions: [item, ...prev.correctiveActions] }));
    syncSingleRecord({
      recordId: item.id,
      recordType: 'correctiveAction',
      siteId: item.siteId,
      title: `${item.referenceCode} — ${item.title}`,
      status: item.status,
      payload: item,
    });
  };

  const handleUpdateCorrectiveAction = (updated: CorrectiveActionItem) => {
    setStore((prev) => ({
      ...prev,
      correctiveActions: prev.correctiveActions.map((a) => (a.id === updated.id ? updated : a)),
    }));
    syncSingleRecord({
      recordId: updated.id,
      recordType: 'correctiveAction',
      siteId: updated.siteId,
      title: `${updated.referenceCode} — ${updated.title}`,
      status: updated.status,
      payload: updated,
    });
  };

  const handleSignInWorker = (record: WorkerSignOn) => {
    setStore((prev) => ({ ...prev, signOns: [record, ...prev.signOns] }));
    syncSingleRecord({
      recordId: record.id,
      recordType: 'signOn',
      siteId: record.siteId,
      title: `${record.workerName} (${record.company})`,
      status: 'On Site',
      payload: record,
    });
  };

  const handleSignOutWorker = (recordId: string) => {
    const nowIso = new Date().toISOString();
    let updatedRecord: WorkerSignOn | null = null;
    setStore((prev) => ({
      ...prev,
      signOns: prev.signOns.map((s) => {
        if (s.id === recordId) {
          updatedRecord = { ...s, signedOutAt: nowIso };
          return updatedRecord;
        }
        return s;
      }),
    }));
    if (updatedRecord) {
      const rec = updatedRecord as WorkerSignOn;
      syncSingleRecord({
        recordId: rec.id,
        recordType: 'signOn',
        siteId: rec.siteId,
        title: `${rec.workerName} (${rec.company})`,
        status: 'Signed Out',
        payload: rec,
        auditMeta: storeRef.current.hrAuditMeta[rec.id],
      });
    }
  };

  const handleUpdateSignOn = (updated: WorkerSignOn) => {
    setStore((prev) => ({
      ...prev,
      signOns: prev.signOns.map((s) => (s.id === updated.id ? updated : s)),
    }));
    syncSingleRecord({
      recordId: updated.id,
      recordType: 'signOn',
      siteId: updated.siteId,
      title: `${updated.workerName} (${updated.company})`,
      status: updated.signedOutAt ? 'Signed Out' : 'On Site',
      payload: updated,
      auditMeta: storeRef.current.hrAuditMeta[updated.id],
    });
  };

  const handleUpdateEmergencyPlan = (siteId: string, plan: EmergencyPlan) => {
    let updatedSite: Site | null = null;
    setStore((prev) => ({
      ...prev,
      sites: prev.sites.map((s) => {
        if (s.id === siteId) {
          updatedSite = { ...s, emergencyPlan: plan };
          return updatedSite;
        }
        return s;
      }),
    }));
    if (updatedSite) {
      const siteObj = updatedSite as Site;
      syncSingleRecord({
        recordId: siteObj.id,
        recordType: 'site',
        siteId: siteObj.id,
        title: siteObj.name,
        status: siteObj.status,
        payload: siteObj,
        auditMeta: storeRef.current.hrAuditMeta[`emg-${siteObj.id}`],
      });
    }
  };

  const handleSaveHrAuditDecision = (params: {
    auditKey: string;
    recordId: string;
    recordType: string;
    recordRef: string;
    siteName: string;
    meta: HrRecordAuditMeta;
    fieldsUpdated: string;
    action: string;
  }) => {
    const logId = generateId('hrlog');
    const nowIso = new Date().toISOString();
    const logEntry: HrAuditLogEntry = {
      id: logId,
      recordId: params.recordId,
      recordType: params.recordType,
      recordRef: params.recordRef,
      siteName: params.siteName,
      actorUid: authUser?.uid || 'local-hr-auditor',
      actorName: actorDisplayName,
      actorEmail: authUser?.email || 'local-session@siteguard.ohs',
      actorRole: cloudCtx?.userRole ?? 'hr_auditor',
      action: params.action,
      fieldsUpdated: params.fieldsUpdated,
      notes: params.meta.hrAuditNotes,
      timestamp: nowIso,
    };

    setStore((prev) => ({
      ...prev,
      hrAuditMeta: {
        ...prev.hrAuditMeta,
        [params.auditKey]: params.meta,
      },
      hrAuditLogs: [logEntry, ...prev.hrAuditLogs],
    }));

    if (authUser && cloudCtx) {
      void appendCloudHrAuditLog({
        ctx: cloudCtx,
        logId,
        recordId: params.recordId,
        recordType: params.recordType,
        recordRef: params.recordRef,
        siteName: params.siteName,
        actorUid: authUser.uid,
        actorName: actorDisplayName,
        actorEmail: authUser.email || 'hr@siteguard.ohs',
        action: params.action,
        fieldsUpdated: params.fieldsUpdated,
        notes: params.meta.hrAuditNotes,
      }).catch(() => {});
    }
  };

  const handleAddFloorPlanMarker = (marker: FloorPlanMarker) => {
    setStore((prev) => ({
      ...prev,
      floorPlanMarkers: [...prev.floorPlanMarkers, marker],
    }));
    syncSingleRecord({
      recordId: marker.id,
      recordType: 'floorPlanMarker',
      siteId: marker.siteId,
      title: marker.label,
      status: marker.type,
      payload: marker,
    });
  };

  const handleUpdateFloorPlanMarker = (updated: FloorPlanMarker) => {
    setStore((prev) => ({
      ...prev,
      floorPlanMarkers: prev.floorPlanMarkers.map((m) => (m.id === updated.id ? updated : m)),
    }));
    syncSingleRecord({
      recordId: updated.id,
      recordType: 'floorPlanMarker',
      siteId: updated.siteId,
      title: updated.label,
      status: updated.type,
      payload: updated,
    });
  };

  const handleDeleteFloorPlanMarker = (markerId: string) => {
    setStore((prev) => ({
      ...prev,
      floorPlanMarkers: prev.floorPlanMarkers.filter((m) => m.id !== markerId),
    }));
    if (authUser && cloudCtx) {
      void deleteCloudRecord(cloudCtx.workspaceId, markerId).catch(() => {});
    }
  };

  const handleSetFloorPlanImage = (siteId: string, dataUrl: string | null) => {
    setStore((prev) => {
      const nextImages = { ...prev.floorPlanImages };
      if (dataUrl) {
        nextImages[siteId] = dataUrl;
      } else {
        delete nextImages[siteId];
      }
      return { ...prev, floorPlanImages: nextImages };
    });
  };

  const openQuickIncident = () => {
    setActiveSection('incidents');
    setShowCreateIncident(true);
  };

  const openQuickHazard = () => {
    setActiveSection('hazards');
    setShowCreateHazard(true);
  };

  const handlePreviewMobileSignOn = (siteId: string, mode: QrTargetMode) => {
    setStore((prev) => ({ ...prev, activeSiteId: siteId }));
    if (mode === 'mobile-signon') {
      setMobileSignOnMode(true);
    } else {
      setMobileSignOnMode(false);
      setActiveSection('inductions');
    }
  };

  const handleExitMobileSignOn = () => {
    setMobileSignOnMode(false);
    setActiveSection('register');
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  if (mobileSignOnMode) {
    return (
      <>
        <Suspense
          fallback={
            <div className="min-h-screen bg-slate-50 p-6 max-w-xl mx-auto">
              <ViewLoadingSkeleton />
            </div>
          }
        >
          <MobileSignOnView
            site={activeSite}
            branding={store.branding}
            signOns={siteSignOns}
            onSignInWorker={handleSignInWorker}
            onSignOutWorker={handleSignOutWorker}
            onOpenInduction={() => {
              setMobileSignOnMode(false);
              setActiveSection('inductions');
            }}
            onExitMobileMode={handleExitMobileSignOn}
            onNotify={notify}
          />
        </Suspense>
        <OfflineIndicator />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 max-w-sm bg-slate-900 text-white px-4 py-3 rounded-lg shadow-lg border border-slate-700 flex items-center gap-2.5 text-xs no-print"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="ml-2 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </>
    );
  }

  if (showStorefront) {
    return (
      <>
        <Suspense
          fallback={
            <div className="min-h-screen bg-slate-50 p-6 max-w-5xl mx-auto">
              <ViewLoadingSkeleton />
            </div>
          }
        >
          <LandingPageView
            isAuthenticated={Boolean(authUser)}
            onStartTrial={() => {
              setShowOnboardingWizard(true);
            }}
            onExploreDemo={() => {
              setShowStorefront(false);
              setActiveSection('overview');
            }}
            onSignIn={() => {
              void handleSignInGoogle();
              setShowStorefront(false);
            }}
            onOpenLegal={(tab) => setLegalModalTab(tab)}
          />
          <OnboardingWizardModal
            open={showOnboardingWizard}
            initialBranding={store.branding}
            onComplete={handleCompleteOnboarding}
            onClose={() => setShowOnboardingWizard(false)}
            onNotify={notify}
          />
          <LegalAndSupportModal
            open={legalModalTab !== null}
            initialTab={legalModalTab ?? 'terms'}
            companyName={store.branding.companyName}
            onClose={() => setLegalModalTab(null)}
          />
        </Suspense>
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-50 max-w-sm bg-slate-900 text-white px-4 py-3 rounded-lg shadow-lg border border-slate-700 flex items-center gap-2.5 text-xs no-print"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="ml-2 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-md focus:bg-slate-900 focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>
      <Sidebar
        branding={store.branding}
        sites={store.sites}
        activeSiteId={activeSite.id}
        onSelectSite={handleSelectSite}
        onOpenNewSiteModal={() => setShowNewSiteModal(true)}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        counts={{
          openIncidents: siteIncidents.filter((i) => i.status !== 'Closed').length,
          openHazards: siteHazards.filter((h) => h.status !== 'Closed').length,
          inspectionsCount: siteInspections.length,
          activeSwms: siteSwms.filter((s) => s.status === 'Active').length,
          sdsCount: siteSds.length,
          inductionsCount: siteInductions.length,
          workersOnSite: siteSignOns.filter((s) => s.signedOutAt === null).length,
          toolboxCount: siteToolboxTalks.length,
          openActionsCount,
          missingAuditData: missingAuditDataCount,
        }}
        authUser={authUser}
        userRole={cloudCtx?.userRole ?? null}
        onSignInGoogle={() => void handleSignInGoogle()}
        onSignOut={() => void handleSignOut()}
        onOpenStorefront={() => setShowStorefront(true)}
        themeMode={themeMode}
        onChangeThemeMode={setThemeMode}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar: Breadcrumb on left, Theme Switcher + PWA Install + Quick Actions on right */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 truncate hidden md:inline">{activeSite.name}</span>
              <span className="text-slate-300 hidden md:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 whitespace-nowrap truncate">
                {SECTION_LABELS[activeSection]}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* 3-Mode Field Theme Switcher: Standard / Outdoor High-Contrast / Dark */}
            <div
              role="group"
              aria-label="Display theme mode"
              className="hidden md:inline-flex items-center rounded-md border border-slate-300 bg-slate-100 p-0.5 shrink-0"
            >
              {(
                [
                  { id: 'standard', label: 'Standard', icon: Sun },
                  { id: 'outdoor', label: 'Outdoor', icon: Contrast },
                  { id: 'dark', label: 'Dark', icon: Moon },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setThemeMode(opt.id)}
                    title={`${opt.label} display theme`}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <PWAInstallButton onNotify={notify} />

            <button
              type="button"
              onClick={openQuickHazard}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Log Hazard
            </button>
            <button
              type="button"
              onClick={openQuickIncident}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              Report Incident
            </button>
          </div>
        </header>

        <main
          id="main-content"
          className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8"
        >
          {activeSection === 'overview' && (
            <OverviewView
              site={activeSite}
              branding={store.branding}
              incidents={siteIncidents}
              hazards={siteHazards}
              inspections={siteInspections}
              swms={siteSwms}
              sdsList={siteSds}
              signOns={siteSignOns}
              expiryAlerts={workspaceExpiryAlerts}
              floorPlanMarkers={siteFloorPlanMarkers}
              floorPlanImageUrl={siteFloorPlanImageUrl}
              onAddFloorPlanMarker={handleAddFloorPlanMarker}
              onUpdateFloorPlanMarker={handleUpdateFloorPlanMarker}
              onDeleteFloorPlanMarker={handleDeleteFloorPlanMarker}
              onSetFloorPlanImage={handleSetFloorPlanImage}
              onNavigate={setActiveSection}
              onOpenNewIncident={openQuickIncident}
              onOpenNewHazard={openQuickHazard}
              onSelectIncident={setSelectedIncidentId}
              onSelectHazard={setSelectedHazardId}
              onChangeJurisdiction={handleChangeSiteJurisdiction}
              onNotify={notify}
            />
          )}

          <Suspense fallback={<ViewLoadingSkeleton />}>
            {activeSection === 'swms' && (
              <SwmsView
                site={activeSite}
                branding={store.branding}
                swmsList={siteSwms}
                onCreateSwms={handleCreateSwms}
                onUpdateSwms={handleUpdateSwms}
                onDeleteSwms={handleDeleteSwms}
                onNotify={notify}
              />
            )}

            {activeSection === 'sds' && (
              <SdsView
                site={activeSite}
                branding={store.branding}
                sdsList={siteSds}
                onCreateSds={handleCreateSds}
                onUpdateSds={handleUpdateSds}
                onDeleteSds={handleDeleteSds}
                onNotify={notify}
              />
            )}

            {activeSection === 'inspections' && (
              <InspectionsView
                site={activeSite}
                branding={store.branding}
                inspections={siteInspections}
                customTemplates={store.customTemplates}
                checklistDrafts={siteChecklistDrafts}
                onSaveInspection={handleSaveInspection}
                onSaveCustomTemplate={handleSaveCustomTemplate}
                onSaveChecklistDraft={handleSaveChecklistDraft}
                onDeleteChecklistDraft={handleDeleteChecklistDraft}
                onRaiseHazardFromInspection={handleCreateHazard}
                onNotify={notify}
              />
            )}

            {activeSection === 'toolbox' && (
              <ToolboxTalksView
                site={activeSite}
                branding={store.branding}
                talks={siteToolboxTalks}
                onCreateTalk={handleCreateToolboxTalk}
                onUpdateTalk={handleUpdateToolboxTalk}
                onNotify={notify}
              />
            )}

            {activeSection === 'incidents' && (
              <IncidentsView
                site={activeSite}
                branding={store.branding}
                incidents={siteIncidents}
                selectedIncidentId={selectedIncidentId}
                onSelectIncident={setSelectedIncidentId}
                showCreateModal={showCreateIncident}
                onOpenCreateModal={() => setShowCreateIncident(true)}
                onCloseCreateModal={() => setShowCreateIncident(false)}
                onCreateIncident={handleCreateIncident}
                onUpdateIncident={handleUpdateIncident}
                onNotify={notify}
              />
            )}

            {activeSection === 'hazards' && (
              <HazardsView
                site={activeSite}
                branding={store.branding}
                hazards={siteHazards}
                selectedHazardId={selectedHazardId}
                onSelectHazard={setSelectedHazardId}
                showCreateModal={showCreateHazard}
                onOpenCreateModal={() => setShowCreateHazard(true)}
                onCloseCreateModal={() => setShowCreateHazard(false)}
                onCreateHazard={handleCreateHazard}
                onUpdateHazard={handleUpdateHazard}
                onNotify={notify}
              />
            )}

            {activeSection === 'actions' && (
              <ComplianceHubView
                store={store}
                activeSite={activeSite}
                onCreateAction={handleCreateCorrectiveAction}
                onUpdateAction={handleUpdateCorrectiveAction}
                onSelectSite={handleSelectSite}
                onNotify={notify}
              />
            )}

            {activeSection === 'inductions' && (
              <SiteInductionsView
                site={activeSite}
                branding={store.branding}
                inductions={siteInductions}
                activeHazards={siteHazards}
                onCreateInduction={handleCreateInduction}
                onUpdateInduction={handleUpdateInduction}
                onNotify={notify}
              />
            )}

            {activeSection === 'register' && (
              <SiteRegisterView
                site={activeSite}
                sites={store.sites}
                branding={store.branding}
                hazards={siteHazards}
                signOns={siteSignOns}
                onSignInWorker={handleSignInWorker}
                onSignOutWorker={handleSignOutWorker}
                onUpdateEmergencyPlan={handleUpdateEmergencyPlan}
                onPreviewMobileSignOn={handlePreviewMobileSignOn}
                onNotify={notify}
              />
            )}

            {activeSection === 'hr-audit' && (
              <HrAuditView
                store={store}
                activeSiteId={activeSite.id}
                authUser={authUser}
                authLoading={authLoading}
                cloudCtx={cloudCtx}
                cloudSyncing={cloudSyncing}
                workspaceMembers={workspaceMembers}
                onSignInGoogle={handleSignInGoogle}
                onSignOut={handleSignOut}
                onSyncAllToCloud={handleSyncAllToCloud}
                onSwitchWorkspace={handleSwitchWorkspace}
                onAddRemoteMember={handleAddRemoteMember}
                onRemoveRemoteMember={handleRemoveRemoteMember}
                onUpdateIncident={handleUpdateIncident}
                onUpdateHazard={handleUpdateHazard}
                onUpdateInspection={handleUpdateInspection}
                onUpdateSwms={handleUpdateSwms}
                onUpdateSds={handleUpdateSds}
                onUpdateSignOn={handleUpdateSignOn}
                onUpdateEmergencyPlan={handleUpdateEmergencyPlan}
                onSaveHrAuditDecision={handleSaveHrAuditDecision}
                onNotify={notify}
              />
            )}

            {activeSection === 'branding' && (
              <BrandingSettingsView
                branding={store.branding}
                recordSummary={{
                  sites: store.sites.length,
                  incidents: store.incidents.length,
                  hazards: store.hazards.length,
                  swms: store.swms.length,
                  inductions: store.inductions.length,
                }}
                onSaveBranding={handleSaveBranding}
                onExportBackup={() => {
                  const filename = `siteguard-ohs-backup-${new Date().toISOString().slice(0, 10)}.json`;
                  downloadJson(filename, store);
                  notify(`Exported workspace backup: ${filename}`);
                }}
                onRestoreBackup={(restoredStore) => {
                  setStore(restoredStore);
                }}
                onStartCleanWorkspace={() => {
                  const clean = createCleanWorkspaceStore(store.branding);
                  setStore(clean);
                  setActiveSection('overview');
                  notify('Clean production workspace ready with your company branding.');
                }}
                onRestoreDemoData={() => {
                  setStore(INITIAL_OHS_STORE);
                  setActiveSection('overview');
                  notify('Reloaded default Australian construction demo data.');
                }}
                onNotify={notify}
              />
            )}
            {activeSection === 'billing' && (
              <BillingAndTeamView
                subscription={store.subscription}
                activeSitesCount={store.sites.length}
                workspaceId={cloudCtx?.workspaceId ?? null}
                authUser={authUser}
                members={workspaceMembers}
                invites={workspaceInvites}
                onSignInGoogle={() => void handleSignInGoogle()}
                onCreateInvite={handleCreateTeamInvite}
                onRevokeInvite={handleRevokeTeamInvite}
                onOpenOnboarding={() => setShowOnboardingWizard(true)}
                onNotify={notify}
              />
            )}
          </Suspense>
        </main>

        <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-3.5 no-print">
          <div className="max-w-[1320px] mx-auto flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-[11px] text-slate-500">
            <p className="leading-relaxed">{PCBU_WHS_DISCLAIMER}</p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 shrink-0">
              <button
                type="button"
                onClick={() => setLegalModalTab('terms')}
                className="text-slate-600 hover:text-slate-900 underline-offset-2 hover:underline"
              >
                Terms of Service
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab('privacy')}
                className="text-slate-600 hover:text-slate-900 underline-offset-2 hover:underline"
              >
                APP 1 Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => setLegalModalTab('support')}
                className="text-slate-600 hover:text-slate-900 underline-offset-2 hover:underline"
              >
                Help &amp; Support
              </button>
              <span className="font-mono text-[10px] text-slate-400">
                {getJurisdictionProfile(activeSite.jurisdiction).code} ·{' '}
                {getJurisdictionProfile(activeSite.jurisdiction).primaryLegislation}
              </span>
            </div>
          </div>
        </footer>
      </div>

      {/* Add New Site Modal */}
      {showNewSiteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px] no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-new-site-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowNewSiteModal(false);
          }}
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 id="add-new-site-title" className="text-base font-semibold text-slate-900">
                Add New Job Site
              </h2>
              <button
                type="button"
                onClick={() => setShowNewSiteModal(false)}
                aria-label="Close add new site dialog"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSite} className="p-6 space-y-4">
              {!siteQuota.canCreateSite && (
                <div className="p-3.5 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span>
                    Active site limit reached ({siteQuota.sitesUsed}/{siteQuota.sitesLimit}). Upgrade
                    your plan to add more job sites.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewSiteModal(false);
                      setActiveSection('billing');
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded whitespace-nowrap self-start sm:self-auto"
                  >
                    Upgrade Plan
                  </button>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Site / Project Name *
                </label>
                <input
                  type="text"
                  required
                  value={newSiteName}
                  onChange={(e) => setNewSiteName(e.target.value)}
                  placeholder="e.g. Parramatta Civic Centre — Level 4"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Project Code</label>
                  <input
                    type="text"
                    value={newSiteCode}
                    onChange={(e) => setNewSiteCode(e.target.value)}
                    placeholder="PRJ-2026-140"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Site Supervisor
                  </label>
                  <input
                    type="text"
                    value={newSiteSupervisor}
                    onChange={(e) => setNewSiteSupervisor(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Street Address *
                </label>
                <input
                  type="text"
                  required
                  value={newSiteAddress}
                  onChange={(e) => setNewSiteAddress(e.target.value)}
                  placeholder="Full street address for emergency responders"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    State / Territory Jurisdiction *
                  </label>
                  <select
                    value={newSiteJurisdiction}
                    onChange={(e) =>
                      setNewSiteJurisdiction(e.target.value as AustralianJurisdiction)
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  >
                    {JURISDICTION_CODES.map((code) => (
                      <option key={code} value={code}>
                        {code} — {AUSTRALIAN_JURISDICTIONS[code].regulatorName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Principal Contractor
                  </label>
                  <input
                    type="text"
                    value={newSiteContractor}
                    onChange={(e) => setNewSiteContractor(e.target.value)}
                    placeholder="Builder / head contractor name"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Auto-configures{' '}
                <span className="font-medium text-slate-700">
                  {AUSTRALIAN_JURISDICTIONS[newSiteJurisdiction].primaryLegislation}
                </span>{' '}
                and 24/7 regulator hotline{' '}
                <span className="font-mono text-slate-700">
                  {AUSTRALIAN_JURISDICTIONS[newSiteJurisdiction].regulatorHotline}
                </span>
                .
              </p>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewSiteModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!siteQuota.canCreateSite}
                  className="px-5 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 disabled:bg-slate-300 rounded-md"
                >
                  Create Site
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        <OnboardingWizardModal
          open={showOnboardingWizard}
          initialBranding={store.branding}
          onComplete={handleCompleteOnboarding}
          onClose={() => setShowOnboardingWizard(false)}
          onNotify={notify}
        />
        <LegalAndSupportModal
          open={legalModalTab !== null}
          initialTab={legalModalTab ?? 'terms'}
          companyName={store.branding.companyName}
          onClose={() => setLegalModalTab(null)}
        />
      </Suspense>

      <OfflineIndicator />

      {/* Non-Blocking Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-slate-900 text-white px-4 py-3 rounded-lg shadow-lg border border-slate-700 flex items-center gap-2.5 text-xs no-print"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="ml-2 text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
