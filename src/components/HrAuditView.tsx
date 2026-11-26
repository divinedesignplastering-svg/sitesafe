import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Edit3,
  FileSearch,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CloudWorkspaceContext } from '../firebase';
import {
  EmergencyPlan,
  HazardItem,
  HrAuditLogEntry,
  HrAuditStatus,
  HrRecordAuditMeta,
  IncidentReport,
  InspectionRecord,
  OhsStore,
  SdsDocument,
  SwmsDocument,
  UserRole,
  WorkerSignOn,
  WorkspaceMemberInfo,
} from '../types/ohs';
import { AuditRecordCategory, HrAuditItem, scanWorkspaceForHrAudit } from '../utils/hrAuditHelpers';
import { downloadCsv, formatDateTime } from '../utils/ohsHelpers';

interface HrAuditViewProps {
  store: OhsStore;
  activeSiteId: string;
  authUser: User | null;
  authLoading: boolean;
  cloudCtx: CloudWorkspaceContext | null;
  cloudSyncing: boolean;
  workspaceMembers: WorkspaceMemberInfo[];
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncAllToCloud: () => Promise<void>;
  onSwitchWorkspace: (workspaceId: string) => Promise<void>;
  onAddRemoteMember: (memberUid: string, email: string, displayName: string, role: UserRole) => Promise<void>;
  onRemoveRemoteMember: (memberUid: string) => Promise<void>;
  onUpdateIncident: (updated: IncidentReport) => void;
  onUpdateHazard: (updated: HazardItem) => void;
  onUpdateInspection: (updated: InspectionRecord) => void;
  onUpdateSwms: (updated: SwmsDocument) => void;
  onUpdateSds: (updated: SdsDocument) => void;
  onUpdateSignOn: (updated: WorkerSignOn) => void;
  onUpdateEmergencyPlan: (siteId: string, plan: EmergencyPlan) => void;
  onSaveHrAuditDecision: (params: {
    auditKey: string;
    recordId: string;
    recordType: string;
    recordRef: string;
    siteName: string;
    meta: HrRecordAuditMeta;
    fieldsUpdated: string;
    action: string;
  }) => void;
  onNotify: (message: string) => void;
}

export const HrAuditView: React.FC<HrAuditViewProps> = ({
  store,
  activeSiteId,
  authUser,
  authLoading,
  cloudCtx,
  cloudSyncing,
  workspaceMembers,
  onSignInGoogle,
  onSignOut,
  onSyncAllToCloud,
  onSwitchWorkspace,
  onAddRemoteMember,
  onRemoveRemoteMember,
  onUpdateIncident,
  onUpdateHazard,
  onUpdateInspection,
  onUpdateSwms,
  onUpdateSds,
  onUpdateSignOn,
  onUpdateEmergencyPlan,
  onSaveHrAuditDecision,
  onNotify,
}) => {
  const [siteScope, setSiteScope] = useState<'all' | 'active'>('all');
  const [completenessFilter, setCompletenessFilter] = useState<
    'missing' | 'pending' | 'verified' | 'all'
  >('missing');
  const [categoryFilter, setCategoryFilter] = useState<'all' | AuditRecordCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // Remote workspace & team access controls
  const [workspaceInput, setWorkspaceInput] = useState('');
  const [showTeamPanel, setShowTeamPanel] = useState(false);
  const [memberUidInput, setMemberUidInput] = useState('');
  const [memberEmailInput, setMemberEmailInput] = useState('');
  const [memberNameInput, setMemberNameInput] = useState('');
  const [memberRoleInput, setMemberRoleInput] = useState<UserRole>('hr_auditor');
  const [authBusy, setAuthBusy] = useState(false);

  // Inline Editor Drafts
  const [auditStatusDraft, setAuditStatusDraft] = useState<HrAuditStatus>('Pending Review');
  const [auditNotesDraft, setAuditNotesDraft] = useState('');
  const [incDraft, setIncDraft] = useState<{
    location: string;
    lat: string;
    lng: string;
    personsInvolved: string;
    witnesses: string;
    immediateActions: string;
    rootCause: string;
    correctiveActions: string;
    status: IncidentReport['status'];
  } | null>(null);
  const [hazDraft, setHazDraft] = useState<{
    location: string;
    controlMeasure: string;
    assignedTo: string;
    dueDate: string;
    status: HazardItem['status'];
  } | null>(null);
  const [inspDraft, setInspDraft] = useState<{
    inspector: string;
    area: string;
    overallNotes: string;
    serialOrRego: string;
    operatorLicence: string;
  } | null>(null);
  const [swmsDraft, setSwmsDraft] = useState<{
    principalContractor: string;
    preparedBy: string;
    reviewDate: string;
    legislationRef: string;
    status: SwmsDocument['status'];
  } | null>(null);
  const [sdsDraft, setSdsDraft] = useState<{
    storageLocation: string;
    maxQuantity: string;
    supplierPhone: string;
    emergencyPhone: string;
    spillProcedure: string;
    expiryDate: string;
  } | null>(null);
  const [signOnDraft, setSignOnDraft] = useState<{
    workerName: string;
    company: string;
    trade: string;
    inductionNumber: string;
    phone: string;
    inductionVerified: boolean;
  } | null>(null);
  const [emgDraft, setEmgDraft] = useState<EmergencyPlan | null>(null);

  const allAuditItems = useMemo(() => scanWorkspaceForHrAudit(store), [store]);

  const scopedItems = useMemo(
    () =>
      siteScope === 'active'
        ? allAuditItems.filter((item) => item.siteId === activeSiteId)
        : allAuditItems,
    [allAuditItems, siteScope, activeSiteId]
  );

  const missingCount = scopedItems.filter((i) => i.missingFields.length > 0).length;
  const verifiedCount = scopedItems.filter((i) => i.hrAuditStatus === 'Verified').length;
  const pendingCount = scopedItems.filter((i) => i.hrAuditStatus === 'Pending Review').length;
  const avgCompleteness =
    scopedItems.length > 0
      ? Math.round(
          scopedItems.reduce((acc, cur) => acc + cur.completenessPct, 0) / scopedItems.length
        )
      : 100;

  const filteredItems = useMemo(() => {
    return scopedItems.filter((item) => {
      if (completenessFilter === 'missing' && item.missingFields.length === 0) return false;
      if (completenessFilter === 'pending' && item.hrAuditStatus !== 'Pending Review') return false;
      if (completenessFilter === 'verified' && item.hrAuditStatus !== 'Verified') return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.referenceCode.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.siteName.toLowerCase().includes(q) ||
          item.missingFields.some((m) => m.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [scopedItems, completenessFilter, categoryFilter, searchQuery]);

  const selectedItem = allAuditItems.find((i) => i.id === selectedItemId) ?? null;

  const openEditor = (item: HrAuditItem) => {
    setSelectedItemId(item.id);
    setAuditStatusDraft(item.hrAuditStatus);
    setAuditNotesDraft(item.hrAuditNotes);
    setIncDraft(null);
    setHazDraft(null);
    setInspDraft(null);
    setSwmsDraft(null);
    setSdsDraft(null);
    setSignOnDraft(null);
    setEmgDraft(null);

    if (item.category === 'incident') {
      const rec = store.incidents.find((x) => x.id === item.recordId);
      if (rec) {
        setIncDraft({
          location: rec.location,
          lat: rec.gps ? String(rec.gps.latitude) : '',
          lng: rec.gps ? String(rec.gps.longitude) : '',
          personsInvolved: rec.personsInvolved,
          witnesses: rec.witnesses,
          immediateActions: rec.immediateActions,
          rootCause: rec.rootCause,
          correctiveActions: rec.correctiveActions,
          status: rec.status,
        });
      }
    } else if (item.category === 'hazard') {
      const rec = store.hazards.find((x) => x.id === item.recordId);
      if (rec) {
        setHazDraft({
          location: rec.location,
          controlMeasure: rec.controlMeasure,
          assignedTo: rec.assignedTo,
          dueDate: rec.dueDate,
          status: rec.status,
        });
      }
    } else if (item.category === 'inspection') {
      const rec = store.inspections.find((x) => x.id === item.recordId);
      if (rec) {
        setInspDraft({
          inspector: rec.inspector,
          area: rec.area,
          overallNotes: rec.overallNotes,
          serialOrRego: rec.plantDetails?.serialOrRego ?? '',
          operatorLicence: rec.plantDetails?.operatorLicence ?? '',
        });
      }
    } else if (item.category === 'swms') {
      const rec = store.swms.find((x) => x.id === item.recordId);
      if (rec) {
        setSwmsDraft({
          principalContractor: rec.principalContractor,
          preparedBy: rec.preparedBy,
          reviewDate: rec.reviewDate,
          legislationRef: rec.legislationRef,
          status: rec.status,
        });
      }
    } else if (item.category === 'sds') {
      const rec = store.sdsList.find((x) => x.id === item.recordId);
      if (rec) {
        setSdsDraft({
          storageLocation: rec.storageLocation,
          maxQuantity: rec.maxQuantity,
          supplierPhone: rec.supplierPhone,
          emergencyPhone: rec.emergencyPhone,
          spillProcedure: rec.spillProcedure,
          expiryDate: rec.expiryDate,
        });
      }
    } else if (item.category === 'signOn') {
      const rec = store.signOns.find((x) => x.id === item.recordId);
      if (rec) {
        setSignOnDraft({
          workerName: rec.workerName,
          company: rec.company,
          trade: rec.trade,
          inductionNumber: rec.inductionNumber,
          phone: rec.phone,
          inductionVerified: rec.inductionVerified,
        });
      }
    } else if (item.category === 'emergencyPlan') {
      const s = store.sites.find((x) => x.id === item.recordId);
      if (s) {
        setEmgDraft({ ...s.emergencyPlan });
      }
    }
  };

  const handleSaveAuditEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;

    const nowIso = new Date().toISOString();
    const actorName = authUser?.displayName || authUser?.email || 'Business HR Auditor';
    const actorRole: UserRole = cloudCtx?.userRole ?? 'hr_auditor';
    const changedLabels: string[] = [];

    if (selectedItem.category === 'incident' && incDraft) {
      const orig = store.incidents.find((x) => x.id === selectedItem.recordId);
      if (orig) {
        const parsedLat = parseFloat(incDraft.lat);
        const parsedLng = parseFloat(incDraft.lng);
        const nextGps =
          !Number.isNaN(parsedLat) && !Number.isNaN(parsedLng)
            ? {
                latitude: Number(parsedLat.toFixed(6)),
                longitude: Number(parsedLng.toFixed(6)),
                accuracyMeters: orig.gps?.accuracyMeters ?? null,
                capturedAt: orig.gps?.capturedAt ?? nowIso,
                source: orig.gps?.source ?? ('manual' as const),
              }
            : orig.gps ?? null;

        if (!orig.gps && nextGps) changedLabels.push('GPS Coordinates');
        if (incDraft.personsInvolved.trim() !== orig.personsInvolved) changedLabels.push('Persons Involved');
        if (incDraft.witnesses.trim() !== orig.witnesses) changedLabels.push('Witnesses');
        if (incDraft.immediateActions.trim() !== orig.immediateActions) changedLabels.push('Immediate Actions');
        if (incDraft.rootCause.trim() !== orig.rootCause) changedLabels.push('Root Cause');
        if (incDraft.correctiveActions.trim() !== orig.correctiveActions) changedLabels.push('Corrective Actions');
        if (incDraft.status !== orig.status) changedLabels.push(`Status (${incDraft.status})`);

        onUpdateIncident({
          ...orig,
          location: incDraft.location.trim() || orig.location,
          gps: nextGps,
          personsInvolved: incDraft.personsInvolved.trim(),
          witnesses: incDraft.witnesses.trim(),
          immediateActions: incDraft.immediateActions.trim(),
          rootCause: incDraft.rootCause.trim(),
          correctiveActions: incDraft.correctiveActions.trim(),
          status: incDraft.status,
          updatedAt: nowIso,
          auditLog: [
            ...orig.auditLog,
            {
              id: `aud-${Date.now()}`,
              timestamp: nowIso,
              actor: `${actorName} (HR Audit)`,
              action: 'Remote HR Missing Data Edit',
              details:
                changedLabels.length > 0
                  ? `HR completed/updated: ${changedLabels.join(', ')}. ${auditNotesDraft.trim()}`
                  : `HR audit status set to ${auditStatusDraft}. ${auditNotesDraft.trim()}`,
            },
          ],
        });
      }
    } else if (selectedItem.category === 'hazard' && hazDraft) {
      const orig = store.hazards.find((x) => x.id === selectedItem.recordId);
      if (orig) {
        if (hazDraft.controlMeasure.trim() !== orig.controlMeasure) changedLabels.push('Control Measure');
        if (hazDraft.assignedTo.trim() !== orig.assignedTo) changedLabels.push('Assigned Owner');
        if (hazDraft.dueDate !== orig.dueDate) changedLabels.push('Due Date');
        if (hazDraft.status !== orig.status) changedLabels.push(`Status (${hazDraft.status})`);
        onUpdateHazard({
          ...orig,
          location: hazDraft.location.trim() || orig.location,
          controlMeasure: hazDraft.controlMeasure.trim(),
          assignedTo: hazDraft.assignedTo.trim(),
          dueDate: hazDraft.dueDate,
          status: hazDraft.status,
          updatedAt: nowIso,
        });
      }
    } else if (selectedItem.category === 'inspection' && inspDraft) {
      const orig = store.inspections.find((x) => x.id === selectedItem.recordId);
      if (orig) {
        if (inspDraft.overallNotes.trim() !== orig.overallNotes) changedLabels.push('Overall Notes');
        if (inspDraft.inspector.trim() !== orig.inspector) changedLabels.push('Inspector');
        if (orig.plantDetails && inspDraft.serialOrRego.trim() !== orig.plantDetails.serialOrRego) {
          changedLabels.push('Plant Serial/Rego');
        }
        if (orig.plantDetails && inspDraft.operatorLicence.trim() !== orig.plantDetails.operatorLicence) {
          changedLabels.push('Operator Licence');
        }
        onUpdateInspection({
          ...orig,
          inspector: inspDraft.inspector.trim() || orig.inspector,
          area: inspDraft.area.trim() || orig.area,
          overallNotes: inspDraft.overallNotes.trim(),
          plantDetails: orig.plantDetails
            ? {
                ...orig.plantDetails,
                serialOrRego: inspDraft.serialOrRego.trim(),
                operatorLicence: inspDraft.operatorLicence.trim(),
              }
            : undefined,
        });
      }
    } else if (selectedItem.category === 'swms' && swmsDraft) {
      const orig = store.swms.find((x) => x.id === selectedItem.recordId);
      if (orig) {
        if (swmsDraft.principalContractor.trim() !== orig.principalContractor) {
          changedLabels.push('Principal Contractor');
        }
        if (swmsDraft.reviewDate !== orig.reviewDate) changedLabels.push('Review Date');
        if (swmsDraft.status !== orig.status) changedLabels.push(`Status (${swmsDraft.status})`);
        onUpdateSwms({
          ...orig,
          principalContractor: swmsDraft.principalContractor.trim(),
          preparedBy: swmsDraft.preparedBy.trim() || orig.preparedBy,
          reviewDate: swmsDraft.reviewDate,
          legislationRef: swmsDraft.legislationRef.trim(),
          status: swmsDraft.status,
          updatedAt: nowIso,
        });
      }
    } else if (selectedItem.category === 'sds' && sdsDraft) {
      const orig = store.sdsList.find((x) => x.id === selectedItem.recordId);
      if (orig) {
        if (sdsDraft.storageLocation.trim() !== orig.storageLocation) changedLabels.push('Storage Location');
        if (sdsDraft.emergencyPhone.trim() !== orig.emergencyPhone) changedLabels.push('Emergency Phone');
        if (sdsDraft.spillProcedure.trim() !== orig.spillProcedure) changedLabels.push('Spill Procedure');
        if (sdsDraft.expiryDate !== orig.expiryDate) changedLabels.push('Expiry Date');
        onUpdateSds({
          ...orig,
          storageLocation: sdsDraft.storageLocation.trim(),
          maxQuantity: sdsDraft.maxQuantity.trim(),
          supplierPhone: sdsDraft.supplierPhone.trim(),
          emergencyPhone: sdsDraft.emergencyPhone.trim(),
          spillProcedure: sdsDraft.spillProcedure.trim(),
          expiryDate: sdsDraft.expiryDate,
          status:
            sdsDraft.expiryDate && sdsDraft.expiryDate >= new Date().toISOString().slice(0, 10)
              ? 'Current'
              : orig.status,
          updatedAt: nowIso,
        });
      }
    } else if (selectedItem.category === 'signOn' && signOnDraft) {
      const orig = store.signOns.find((x) => x.id === selectedItem.recordId);
      if (orig) {
        if (signOnDraft.inductionNumber.trim() !== orig.inductionNumber) {
          changedLabels.push('Induction #');
        }
        if (signOnDraft.phone.trim() !== orig.phone) changedLabels.push('Worker Phone');
        if (signOnDraft.inductionVerified !== orig.inductionVerified) {
          changedLabels.push('Induction Verification');
        }
        onUpdateSignOn({
          ...orig,
          workerName: signOnDraft.workerName.trim() || orig.workerName,
          company: signOnDraft.company.trim() || orig.company,
          trade: signOnDraft.trade.trim(),
          inductionNumber: signOnDraft.inductionNumber.trim(),
          phone: signOnDraft.phone.trim(),
          inductionVerified: signOnDraft.inductionVerified,
        });
      }
    } else if (selectedItem.category === 'emergencyPlan' && emgDraft) {
      changedLabels.push('Emergency Contacts & Evacuation Plan');
      onUpdateEmergencyPlan(selectedItem.recordId, emgDraft);
    }

    onSaveHrAuditDecision({
      auditKey: selectedItem.id,
      recordId: selectedItem.recordId,
      recordType: selectedItem.categoryLabel,
      recordRef: selectedItem.referenceCode,
      siteName: selectedItem.siteName,
      meta: {
        hrAuditStatus: auditStatusDraft,
        hrAuditNotes: auditNotesDraft.trim(),
        hrReviewedBy: actorName,
        hrReviewedAt: nowIso,
        updatedBy: actorName,
        updatedByRole: actorRole,
      },
      fieldsUpdated:
        changedLabels.length > 0 ? changedLabels.join(', ') : `Audit status: ${auditStatusDraft}`,
      action:
        changedLabels.length > 0
          ? 'Missing Data Added & HR Inspected'
          : `HR Audit Marked ${auditStatusDraft}`,
    });

    setSelectedItemId(null);
    onNotify(`Saved HR audit & updated ${selectedItem.referenceCode}.`);
  };

  const handleExportAuditCsv = () => {
    downloadCsv(
      `hr-compliance-audit-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Site',
        'Category',
        'Reference',
        'Record Title',
        'Record Status',
        'Completeness %',
        'Missing Fields',
        'HR Audit Status',
        'HR Reviewed By',
        'HR Notes',
      ],
      filteredItems.map((i) => [
        i.siteName,
        i.categoryLabel,
        i.referenceCode,
        i.title,
        i.status,
        `${i.completenessPct}%`,
        i.missingFields.join('; ') || 'None',
        i.hrAuditStatus,
        i.hrReviewedBy || 'Unreviewed',
        i.hrAuditNotes,
      ])
    );
    onNotify(`Exported ${filteredItems.length} HR audit records to CSV.`);
  };

  const handleAutoTagIncidentGps = () => {
    if (!incDraft) return;
    if (!navigator.geolocation) {
      onNotify('Browser geolocation unavailable. Enter latitude/longitude manually.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIncDraft((prev) =>
          prev
            ? {
                ...prev,
                lat: pos.coords.latitude.toFixed(6),
                lng: pos.coords.longitude.toFixed(6),
              }
            : prev
        );
        onNotify('Tagged current GPS coordinates.');
      },
      () => {
        onNotify('Location permission blocked. Enter GPS coordinates manually.');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Remote Business HR Audit & Missing Data Review
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Sign in remotely to inspect all sites, identify incomplete OHS compliance records, fill in missing fields, and log HR verification.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportAuditCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export HR Audit CSV
          </button>
          {authUser && (
            <button
              type="button"
              onClick={() => setShowTeamPanel((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
            >
              <Users className="h-3.5 w-3.5" />
              Remote HR Access ({workspaceMembers.length})
            </button>
          )}
        </div>
      </div>

      {/* Remote Sign-In & Cloud Sync Card */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        {!authUser ? (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CloudOff className="h-5 w-5 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Remote Business HR Sign-In (Cloud Sync Offline)
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 max-w-2xl leading-relaxed">
                  Sign in with Google to authenticate as a remote HR Auditor or Site Supervisor, sync workplace safety records to Cloud Firestore across devices, and record signed HR audit trails.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={authLoading || authBusy}
              onClick={async () => {
                setAuthBusy(true);
                try {
                  await onSignInGoogle();
                } finally {
                  setAuthBusy(false);
                }
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="h-4 w-4" />
              {authBusy ? 'Signing In...' : 'Sign In with Google (Remote HR)'}
            </button>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <Cloud className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                  <span className="font-semibold text-slate-900">
                    {authUser.displayName || authUser.email}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600 font-mono">{authUser.email}</span>
                  <span className="text-slate-400">·</span>
                  <span className="font-semibold text-emerald-700">
                    {cloudCtx?.userRole === 'hr_auditor'
                      ? 'Business HR Auditor (Full Edit)'
                      : 'Site Supervisor'}
                  </span>
                </div>
                {cloudCtx && (
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>
                      Workspace:{' '}
                      <span className="font-mono text-slate-800 font-medium">
                        {cloudCtx.workspaceId}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(cloudCtx.workspaceId);
                        onNotify(`Copied Workspace ID: ${cloudCtx.workspaceId}`);
                      }}
                      className="inline-flex items-center gap-1 text-orange-700 hover:text-orange-800 font-medium"
                    >
                      <Copy className="h-3 w-3" />
                      Copy ID
                    </button>
                    <span>
                      Your UID:{' '}
                      <span className="font-mono text-slate-700">{authUser.uid}</span>
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={() => void onSyncAllToCloud()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-md whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                {cloudSyncing ? 'Syncing...' : 'Sync All to Cloud'}
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        )}

        {/* Remote Team Access & Shared Workspace Switcher */}
        {authUser && showTeamPanel && cloudCtx && (
          <div className="mt-5 pt-5 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Switch to a colleague's Workspace ID */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-900">
                Connect to Another Business Workspace ID
              </h3>
              <p className="text-xs text-slate-500">
                To remotely audit another site workspace, share your User ID (<span className="font-mono text-slate-700">{authUser.uid}</span>) with the workspace owner, then enter their Workspace ID below.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={workspaceInput}
                  onChange={(e) => setWorkspaceInput(e.target.value)}
                  placeholder="Enter Workspace ID (e.g. ws_...)"
                  className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!workspaceInput.trim()) return;
                    void onSwitchWorkspace(workspaceInput.trim());
                    setWorkspaceInput('');
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
                >
                  Open Workspace
                </button>
              </div>
            </div>

            {/* Authorize a Remote HR Auditor */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-900">
                Authorize Remote HR Auditor or Supervisor
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={memberUidInput}
                  onChange={(e) => setMemberUidInput(e.target.value)}
                  placeholder="Colleague Firebase UID *"
                  className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
                <input
                  type="email"
                  value={memberEmailInput}
                  onChange={(e) => setMemberEmailInput(e.target.value)}
                  placeholder="Colleague Email *"
                  className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={memberNameInput}
                  onChange={(e) => setMemberNameInput(e.target.value)}
                  placeholder="Full Name"
                  className="rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <div className="flex gap-2">
                  <select
                    value={memberRoleInput}
                    onChange={(e) => setMemberRoleInput(e.target.value as UserRole)}
                    className="flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-xs bg-white"
                  >
                    <option value="hr_auditor">Business HR Auditor</option>
                    <option value="supervisor">Site Supervisor</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      if (!memberUidInput.trim() || !memberEmailInput.trim()) return;
                      void onAddRemoteMember(
                        memberUidInput.trim(),
                        memberEmailInput.trim(),
                        memberNameInput.trim() || memberEmailInput.trim().split('@')[0],
                        memberRoleInput
                      );
                      setMemberUidInput('');
                      setMemberEmailInput('');
                      setMemberNameInput('');
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Grant
                  </button>
                </div>
              </div>

              {workspaceMembers.length > 0 && (
                <div className="divide-y divide-slate-100 border-t border-slate-200 pt-2">
                  {workspaceMembers.map((m) => (
                    <div key={m.userId} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-medium text-slate-900">{m.displayName}</span>
                        <span className="text-slate-500"> · {m.email} · </span>
                        <span className="font-medium text-slate-700">
                          {m.role === 'hr_auditor' ? 'HR Auditor' : 'Supervisor'}
                        </span>
                      </div>
                      {m.userId !== cloudCtx.ownerId && (
                        <button
                          type="button"
                          onClick={() => void onRemoveRemoteMember(m.userId)}
                          className="text-red-700 hover:text-red-800 font-medium whitespace-nowrap"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* HR Audit KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Data Completeness Score</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900">
              {avgCompleteness}%
            </span>
            <span className="text-xs text-slate-500">{scopedItems.length} total records</span>
          </div>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Records Missing Data</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`font-mono text-3xl font-semibold tabular-nums ${
                missingCount > 0 ? 'text-red-700' : 'text-emerald-700'
              }`}
            >
              {missingCount}
            </span>
            <span className="text-xs text-slate-500">Require HR completion</span>
          </div>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">HR Verified Records</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-emerald-700">
              {verifiedCount}
            </span>
            <span className="text-xs text-slate-500">{pendingCount} pending review</span>
          </div>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Remote HR Audit Actions</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900">
              {store.hrAuditLogs.length}
            </span>
            <span className="text-xs text-slate-500">Immutable log entries</span>
          </div>
        </div>
      </section>

      {/* Filters Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search site, reference, or missing field..."
              className="w-full rounded-md border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-orange-600 focus:bg-white focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by workplace record type"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | AuditRecordCategory)}
            className="rounded-md border border-slate-200 bg-slate-50 py-2 px-3 text-xs text-slate-700 focus:border-orange-600 focus:bg-white focus:outline-none"
          >
            <option value="all">All Record Categories</option>
            <option value="incident">Incident Reports</option>
            <option value="hazard">Hazard Register</option>
            <option value="inspection">Safety Checklists</option>
            <option value="swms">SWMS / SOPs</option>
            <option value="sds">Safety Data Sheets</option>
            <option value="signOn">Worker Sign-Ons</option>
            <option value="emergencyPlan">Emergency Plans</option>
          </select>

          <select
            aria-label="Site scope"
            value={siteScope}
            onChange={(e) => setSiteScope(e.target.value as 'all' | 'active')}
            className="rounded-md border border-slate-200 bg-slate-50 py-2 px-3 text-xs text-slate-700 focus:border-orange-600 focus:bg-white focus:outline-none"
          >
            <option value="all">All Job Sites ({store.sites.length})</option>
            <option value="active">Active Site Only</option>
          </select>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'missing', label: `Missing Data (${missingCount})` },
              { id: 'pending', label: `Pending (${pendingCount})` },
              { id: 'verified', label: `Verified (${verifiedCount})` },
              { id: 'all', label: `All (${scopedItems.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCompletenessFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                completenessFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main HR Inspection Queue Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSearch className="h-4 w-4 text-orange-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Compliance Inspection & Missing-Data Queue ({filteredItems.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Select any record to inspect and add missing information
          </span>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-10 text-center">
            <CheckCircle2 className="h-6 w-6 text-emerald-700 mx-auto" />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              No records match this HR audit filter
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Switch to “All” or “Pending” to inspect and verify completed compliance records.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">Record & Site</th>
                  <th className="py-3 px-4 whitespace-nowrap">Category</th>
                  <th className="py-3 px-4">Missing Fields Detected</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Complete</th>
                  <th className="py-3 px-4 whitespace-nowrap">HR Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-4 align-top max-w-xs">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-medium text-slate-800">
                          {item.referenceCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{item.siteName}</span>
                      </div>
                      <p className="mt-0.5 text-sm font-medium text-slate-900 line-clamp-1">
                        {item.title}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap align-top">
                      {item.categoryLabel}
                    </td>
                    <td className="py-3.5 px-4 text-xs align-top max-w-sm">
                      {item.missingFields.length > 0 ? (
                        <span className="text-red-700 font-medium">
                          {item.missingFields.join(' · ')}
                        </span>
                      ) : (
                        <span className="text-emerald-700">All mandatory fields present</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-right text-slate-800 whitespace-nowrap align-top">
                      {item.completenessPct}%
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap align-top">
                      <span
                        className={
                          item.hrAuditStatus === 'Verified'
                            ? 'text-emerald-700 font-semibold'
                            : item.hrAuditStatus === 'Missing Data'
                            ? 'text-red-700 font-semibold'
                            : 'text-amber-700 font-medium'
                        }
                      >
                        {item.hrAuditStatus}
                      </span>
                      {item.hrReviewedBy && (
                        <span className="block text-[11px] text-slate-500 truncate max-w-[130px]">
                          By {item.hrReviewedBy}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                      <button
                        type="button"
                        onClick={() => openEditor(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        {item.missingFields.length > 0 ? 'Fill Missing Data' : 'Inspect & Verify'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Immutable Remote HR Audit Trail */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Remote HR Audit & Edit History ({store.hrAuditLogs.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500">Append-only compliance activity log</span>
        </div>

        {store.hrAuditLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No remote HR edits or verifications logged yet. Open any record above to inspect and complete missing fields.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 max-h-80 overflow-y-auto">
            {store.hrAuditLogs.map((log: HrAuditLogEntry) => (
              <div
                key={log.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">
                    {log.action}{' '}
                    <span className="font-mono font-normal text-slate-600">
                      ({log.recordRef} · {log.recordType})
                    </span>
                  </p>
                  <p className="text-slate-600 mt-0.5">
                    {log.siteName} · Updated: {log.fieldsUpdated}
                    {log.notes ? ` · Note: ${log.notes}` : ''}
                  </p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <p className="font-medium text-slate-800">{log.actorName}</p>
                  <p className="font-mono text-slate-500 tabular-nums">
                    {formatDateTime(log.timestamp)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* HR AUDIT & MISSING-DATA EDITOR DRAWER */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="flex-1"
            onClick={() => setSelectedItemId(null)}
            aria-hidden="true"
          />
          <div className="w-full max-w-2xl bg-white h-full border-l border-slate-200 shadow-xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">
                  {selectedItem.categoryLabel} ·{' '}
                  <span className="font-mono font-medium text-slate-800">
                    {selectedItem.referenceCode}
                  </span>{' '}
                  · {selectedItem.siteName}
                </p>
                <h2 className="mt-0.5 text-base font-semibold text-slate-900">
                  {selectedItem.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItemId(null)}
                aria-label="Close HR editor"
                className="p-1.5 text-slate-400 hover:text-slate-800 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAuditEdit} className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Highlighted Missing Data Alert */}
              {selectedItem.missingFields.length > 0 ? (
                <div className="p-4 rounded-md border border-red-200 bg-red-50/70 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    Missing Compliance Data ({selectedItem.missingFields.length})
                  </div>
                  <p className="text-xs text-red-700">
                    {selectedItem.missingFields.join(' · ')}
                  </p>
                </div>
              ) : (
                <div className="p-3.5 rounded-md border border-emerald-200 bg-emerald-50/70 flex items-center gap-2 text-xs text-emerald-800 font-medium">
                  <ClipboardCheck className="h-4 w-4 shrink-0" />
                  All mandatory compliance fields are populated. Ready for HR verification.
                </div>
              )}

              {/* Record-Specific Inline Editor */}
              {selectedItem.category === 'incident' && incDraft && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Site Location / Zone
                      </label>
                      <input
                        type="text"
                        value={incDraft.location}
                        onChange={(e) => setIncDraft({ ...incDraft, location: e.target.value })}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Incident Status
                      </label>
                      <select
                        value={incDraft.status}
                        onChange={(e) =>
                          setIncDraft({
                            ...incDraft,
                            status: e.target.value as IncidentReport['status'],
                          })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs bg-white"
                      >
                        <option value="Reported">Reported</option>
                        <option value="Under Investigation">Under Investigation</option>
                        <option value="Actions Assigned">Actions Assigned</option>
                        <option value="Closed">Closed</option>
                      </select>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-orange-700" />
                        GPS Incident Coordinates
                      </span>
                      <button
                        type="button"
                        onClick={handleAutoTagIncidentGps}
                        className="text-xs font-medium text-orange-700 hover:text-orange-800"
                      >
                        Auto-Tag Current GPS
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={incDraft.lat}
                        onChange={(e) => setIncDraft({ ...incDraft, lat: e.target.value })}
                        placeholder="Latitude (e.g. -33.86142)"
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                      <input
                        type="text"
                        value={incDraft.lng}
                        onChange={(e) => setIncDraft({ ...incDraft, lng: e.target.value })}
                        placeholder="Longitude (e.g. 151.20194)"
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Persons Involved
                      </label>
                      <input
                        type="text"
                        value={incDraft.personsInvolved}
                        onChange={(e) =>
                          setIncDraft({ ...incDraft, personsInvolved: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Witnesses
                      </label>
                      <input
                        type="text"
                        value={incDraft.witnesses}
                        onChange={(e) => setIncDraft({ ...incDraft, witnesses: e.target.value })}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Immediate Containment / First Aid Actions
                    </label>
                    <textarea
                      rows={2}
                      value={incDraft.immediateActions}
                      onChange={(e) =>
                        setIncDraft({ ...incDraft, immediateActions: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Root Cause Findings
                    </label>
                    <textarea
                      rows={2}
                      value={incDraft.rootCause}
                      onChange={(e) => setIncDraft({ ...incDraft, rootCause: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Corrective & Preventative Actions
                    </label>
                    <textarea
                      rows={2}
                      value={incDraft.correctiveActions}
                      onChange={(e) =>
                        setIncDraft({ ...incDraft, correctiveActions: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              {selectedItem.category === 'hazard' && hazDraft && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Location
                      </label>
                      <input
                        type="text"
                        value={hazDraft.location}
                        onChange={(e) => setHazDraft({ ...hazDraft, location: e.target.value })}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Status
                      </label>
                      <select
                        value={hazDraft.status}
                        onChange={(e) =>
                          setHazDraft({
                            ...hazDraft,
                            status: e.target.value as HazardItem['status'],
                          })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs bg-white"
                      >
                        <option value="Open">Open</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Controlled">Controlled</option>
                        <option value="Closed">Closed</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Assigned Owner
                      </label>
                      <input
                        type="text"
                        value={hazDraft.assignedTo}
                        onChange={(e) => setHazDraft({ ...hazDraft, assignedTo: e.target.value })}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Target Due Date
                      </label>
                      <input
                        type="date"
                        value={hazDraft.dueDate}
                        onChange={(e) => setHazDraft({ ...hazDraft, dueDate: e.target.value })}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Control Measure
                    </label>
                    <textarea
                      rows={3}
                      value={hazDraft.controlMeasure}
                      onChange={(e) =>
                        setHazDraft({ ...hazDraft, controlMeasure: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              {selectedItem.category === 'inspection' && inspDraft && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Inspector / Supervisor Name
                      </label>
                      <input
                        type="text"
                        value={inspDraft.inspector}
                        onChange={(e) =>
                          setInspDraft({ ...inspDraft, inspector: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Inspected Area / Zone
                      </label>
                      <input
                        type="text"
                        value={inspDraft.area}
                        onChange={(e) => setInspDraft({ ...inspDraft, area: e.target.value })}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Plant Serial / Rego (if applicable)
                      </label>
                      <input
                        type="text"
                        value={inspDraft.serialOrRego}
                        onChange={(e) =>
                          setInspDraft({ ...inspDraft, serialOrRego: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Operator Licence / VOC #
                      </label>
                      <input
                        type="text"
                        value={inspDraft.operatorLicence}
                        onChange={(e) =>
                          setInspDraft({ ...inspDraft, operatorLicence: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Overall Assessment / Follow-Up Notes
                    </label>
                    <textarea
                      rows={3}
                      value={inspDraft.overallNotes}
                      onChange={(e) =>
                        setInspDraft({ ...inspDraft, overallNotes: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              {selectedItem.category === 'swms' && swmsDraft && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Principal Contractor
                      </label>
                      <input
                        type="text"
                        value={swmsDraft.principalContractor}
                        onChange={(e) =>
                          setSwmsDraft({ ...swmsDraft, principalContractor: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Prepared By
                      </label>
                      <input
                        type="text"
                        value={swmsDraft.preparedBy}
                        onChange={(e) =>
                          setSwmsDraft({ ...swmsDraft, preparedBy: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Review Date
                      </label>
                      <input
                        type="date"
                        value={swmsDraft.reviewDate}
                        onChange={(e) =>
                          setSwmsDraft({ ...swmsDraft, reviewDate: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Document Status
                      </label>
                      <select
                        value={swmsDraft.status}
                        onChange={(e) =>
                          setSwmsDraft({
                            ...swmsDraft,
                            status: e.target.value as SwmsDocument['status'],
                          })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs bg-white"
                      >
                        <option value="Active">Active</option>
                        <option value="Under Review">Under Review</option>
                        <option value="Archived">Archived</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Legislation & Codes Reference
                    </label>
                    <input
                      type="text"
                      value={swmsDraft.legislationRef}
                      onChange={(e) =>
                        setSwmsDraft({ ...swmsDraft, legislationRef: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              {selectedItem.category === 'sds' && sdsDraft && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Storage Location
                      </label>
                      <input
                        type="text"
                        value={sdsDraft.storageLocation}
                        onChange={(e) =>
                          setSdsDraft({ ...sdsDraft, storageLocation: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Max Quantity Stored
                      </label>
                      <input
                        type="text"
                        value={sdsDraft.maxQuantity}
                        onChange={(e) =>
                          setSdsDraft({ ...sdsDraft, maxQuantity: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        24/7 Emergency Phone
                      </label>
                      <input
                        type="text"
                        value={sdsDraft.emergencyPhone}
                        onChange={(e) =>
                          setSdsDraft({ ...sdsDraft, emergencyPhone: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        5-Year SDS Expiry Date
                      </label>
                      <input
                        type="date"
                        value={sdsDraft.expiryDate}
                        onChange={(e) =>
                          setSdsDraft({ ...sdsDraft, expiryDate: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Spill Containment Procedure
                    </label>
                    <textarea
                      rows={3}
                      value={sdsDraft.spillProcedure}
                      onChange={(e) =>
                        setSdsDraft({ ...sdsDraft, spillProcedure: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              {selectedItem.category === 'signOn' && signOnDraft && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Worker Full Name
                      </label>
                      <input
                        type="text"
                        value={signOnDraft.workerName}
                        onChange={(e) =>
                          setSignOnDraft({ ...signOnDraft, workerName: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Company / Contractor
                      </label>
                      <input
                        type="text"
                        value={signOnDraft.company}
                        onChange={(e) =>
                          setSignOnDraft({ ...signOnDraft, company: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Trade / Role
                      </label>
                      <input
                        type="text"
                        value={signOnDraft.trade}
                        onChange={(e) =>
                          setSignOnDraft({ ...signOnDraft, trade: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Mobile Phone
                      </label>
                      <input
                        type="tel"
                        value={signOnDraft.phone}
                        onChange={(e) =>
                          setSignOnDraft({ ...signOnDraft, phone: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Induction / White Card #
                      </label>
                      <input
                        type="text"
                        value={signOnDraft.inductionNumber}
                        onChange={(e) =>
                          setSignOnDraft({ ...signOnDraft, inductionNumber: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={signOnDraft.inductionVerified}
                          onChange={(e) =>
                            setSignOnDraft({
                              ...signOnDraft,
                              inductionVerified: e.target.checked,
                            })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-orange-700"
                        />
                        HR Verified Induction Ticket
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {selectedItem.category === 'emergencyPlan' && emgDraft && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Site Manager
                      </label>
                      <input
                        type="text"
                        value={emgDraft.siteManager}
                        onChange={(e) => setEmgDraft({ ...emgDraft, siteManager: e.target.value })}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Site Manager Phone
                      </label>
                      <input
                        type="tel"
                        value={emgDraft.siteManagerPhone}
                        onChange={(e) =>
                          setEmgDraft({ ...emgDraft, siteManagerPhone: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        First Aid Officer
                      </label>
                      <input
                        type="text"
                        value={emgDraft.firstAidOfficer}
                        onChange={(e) =>
                          setEmgDraft({ ...emgDraft, firstAidOfficer: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        First Aid Phone
                      </label>
                      <input
                        type="tel"
                        value={emgDraft.firstAidPhone}
                        onChange={(e) =>
                          setEmgDraft({ ...emgDraft, firstAidPhone: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Fire Warden
                      </label>
                      <input
                        type="text"
                        value={emgDraft.fireWarden}
                        onChange={(e) => setEmgDraft({ ...emgDraft, fireWarden: e.target.value })}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Fire Warden Phone
                      </label>
                      <input
                        type="tel"
                        value={emgDraft.fireWardenPhone}
                        onChange={(e) =>
                          setEmgDraft({ ...emgDraft, fireWardenPhone: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Assembly Point
                    </label>
                    <input
                      type="text"
                      value={emgDraft.assemblyPoint}
                      onChange={(e) => setEmgDraft({ ...emgDraft, assemblyPoint: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nearest Hospital
                    </label>
                    <input
                      type="text"
                      value={emgDraft.nearestHospital}
                      onChange={(e) =>
                        setEmgDraft({ ...emgDraft, nearestHospital: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              )}

              {/* HR Verification Decision */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <h3 className="text-xs font-semibold text-slate-900">
                  HR Auditor Verification Sign-Off
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(['Pending Review', 'Missing Data', 'Verified'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setAuditStatusDraft(status)}
                      className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors ${
                        auditStatusDraft === status
                          ? status === 'Verified'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : status === 'Missing Data'
                            ? 'bg-red-700 text-white border-red-700'
                            : 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    HR Audit Inspection Notes
                  </label>
                  <textarea
                    rows={2}
                    value={auditNotesDraft}
                    onChange={(e) => setAuditNotesDraft(e.target.value)}
                    placeholder="Record compliance review findings, follow-up instructions, or data source..."
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedItemId(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Save Changes & Log HR Audit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
