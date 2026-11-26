import React, { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  AlertOctagon,
  BarChart3,
  CheckCircle2,
  Clock,
  FileDown,
  Flame,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  CorrectiveActionItem,
  CorrectiveActionPriority,
  OhsStore,
  Site,
} from '../types/ohs';
import { collectWorkspaceExpiryAlerts, evaluateExpiryDate } from '../utils/expiryHelpers';
import { calculateRiskScore, formatDateShort, generateId } from '../utils/ohsHelpers';

interface ComplianceHubViewProps {
  store: OhsStore;
  activeSite: Site;
  onCreateAction: (item: CorrectiveActionItem) => void;
  onUpdateAction: (updated: CorrectiveActionItem) => void;
  onSelectSite: (siteId: string) => void;
  onNotify: (message: string) => void;
}

function getActionEscalationState(item: CorrectiveActionItem): {
  level: 'closed' | 'critical-overdue' | 'overdue' | 'due-soon' | 'on-track';
  label: string;
  textClass: string;
  rowClass: string;
} {
  if (item.status === 'Verified Closed') {
    return {
      level: 'closed',
      label: 'Verified Closed',
      textClass: 'text-emerald-700',
      rowClass: '',
    };
  }
  const ev = evaluateExpiryDate(item.dueDate);
  if (ev.daysRemaining !== null && ev.daysRemaining < -5) {
    return {
      level: 'critical-overdue',
      label: `Critical Escalation (${Math.abs(ev.daysRemaining)}d overdue)`,
      textClass: 'text-red-700 font-semibold',
      rowClass: 'bg-red-50/70',
    };
  }
  if (ev.daysRemaining !== null && ev.daysRemaining < 0) {
    return {
      level: 'overdue',
      label: `Overdue (${Math.abs(ev.daysRemaining)}d late)`,
      textClass: 'text-red-700 font-medium',
      rowClass: 'bg-red-50/40',
    };
  }
  if (ev.daysRemaining !== null && ev.daysRemaining <= 3) {
    return {
      level: 'due-soon',
      label: ev.daysRemaining === 0 ? 'Due Today' : `Escalates in ${ev.daysRemaining}d`,
      textClass: 'text-amber-800 font-medium',
      rowClass: 'bg-amber-50/60',
    };
  }
  return {
    level: 'on-track',
    label: item.status === 'Escalated' ? 'Escalated' : 'On Track',
    textClass: item.status === 'Escalated' ? 'text-orange-700 font-medium' : 'text-slate-600',
    rowClass: '',
  };
}

export const ComplianceHubView: React.FC<ComplianceHubViewProps> = ({
  store,
  activeSite,
  onCreateAction,
  onUpdateAction,
  onSelectSite,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'actions' | 'analytics'>('actions');
  const [siteScope, setSiteScope] = useState<'all' | 'active'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Create CAPA Form State
  const [title, setTitle] = useState('');
  const [sourceType, setSourceType] = useState<CorrectiveActionItem['sourceType']>('Hazard');
  const [sourceRef, setSourceRef] = useState('');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [escalationOwner, setEscalationOwner] = useState(
    `${activeSite.siteSupervisor} (Site Supervisor)`
  );
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [priority, setPriority] = useState<CorrectiveActionPriority>('High');

  const siteMap = useMemo(
    () => new Map(store.sites.map((s) => [s.id, s])),
    [store.sites]
  );

  const allExpiryAlerts = useMemo(() => collectWorkspaceExpiryAlerts(store), [store]);

  const scopedActions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return store.correctiveActions
      .filter((a) => (siteScope === 'active' ? a.siteId === activeSite.id : true))
      .filter((a) => {
        if (!q) return true;
        return (
          a.title.toLowerCase().includes(q) ||
          a.referenceCode.toLowerCase().includes(q) ||
          a.assignedTo.toLowerCase().includes(q) ||
          a.sourceRef.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.status === 'Verified Closed' && b.status !== 'Verified Closed') return 1;
        if (a.status !== 'Verified Closed' && b.status === 'Verified Closed') return -1;
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [store.correctiveActions, siteScope, activeSite.id, searchQuery]);

  const overdueCount = store.correctiveActions.filter((a) => {
    if (a.status === 'Verified Closed') return false;
    const ev = evaluateExpiryDate(a.dueDate);
    return ev.daysRemaining !== null && ev.daysRemaining < 0;
  }).length;

  const escalatedCount = store.correctiveActions.filter(
    (a) => a.status === 'Escalated'
  ).length;

  const openActionsCount = store.correctiveActions.filter(
    (a) => a.status !== 'Verified Closed'
  ).length;

  // Multi-Site Executive Analytics Roll-up
  const siteAnalytics = useMemo(() => {
    return store.sites.map((s) => {
      const incidents = store.incidents.filter((i) => i.siteId === s.id);
      const openIncidents = incidents.filter((i) => i.status !== 'Closed').length;
      const hazards = store.hazards.filter((h) => h.siteId === s.id);
      const highHazards = hazards.filter(
        (h) => h.status !== 'Closed' && calculateRiskScore(h.likelihood, h.consequence) >= 10
      ).length;
      const inspections = store.inspections.filter((i) => i.siteId === s.id);
      const avgPassRate =
        inspections.length > 0
          ? Math.round(
              inspections.reduce((acc, i) => acc + i.passRate, 0) / inspections.length
            )
          : 100;
      const inductions = store.inductions.filter((ind) => ind.siteId === s.id).length;
      const talks = store.toolboxTalks.filter((t) => t.siteId === s.id).length;
      const actions = store.correctiveActions.filter((a) => a.siteId === s.id);
      const overdueActions = actions.filter((a) => {
        if (a.status === 'Verified Closed') return false;
        const ev = evaluateExpiryDate(a.dueDate);
        return ev.daysRemaining !== null && ev.daysRemaining < 0;
      }).length;
      const expiryIssues = allExpiryAlerts.filter((e) => e.siteId === s.id);
      const expiredCards = expiryIssues.filter((e) => e.status === 'expired').length;
      const expiringSoonCards = expiryIssues.filter((e) => e.status === 'expiring-soon').length;

      // Practical compliance health score (penalizes overdue actions, expired cards, open high hazards)
      const penalty =
        overdueActions * 10 +
        expiredCards * 12 +
        expiringSoonCards * 4 +
        highHazards * 8 +
        openIncidents * 5;
      const complianceScore = Math.max(0, Math.min(100, Math.round(avgPassRate - penalty * 0.4)));

      return {
        site: s,
        openIncidents,
        highHazards,
        avgPassRate,
        inductions,
        talks,
        overdueActions,
        expiredCards,
        expiringSoonCards,
        complianceScore,
      };
    });
  }, [store, allExpiryAlerts]);

  const orgComplianceAvg = useMemo(() => {
    if (siteAnalytics.length === 0) return 100;
    return Math.round(
      siteAnalytics.reduce((sum, s) => sum + s.complianceScore, 0) / siteAnalytics.length
    );
  }, [siteAnalytics]);

  const handleCreateAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !assignedTo.trim()) return;
    const nowIso = new Date().toISOString();
    const item: CorrectiveActionItem = {
      id: generateId('capa'),
      siteId: activeSite.id,
      referenceCode: `CAPA-${new Date().getFullYear()}-${String(
        store.correctiveActions.length + 20
      ).padStart(3, '0')}`,
      title: title.trim(),
      sourceType,
      sourceRef: sourceRef.trim() || activeSite.projectCode,
      description: description.trim() || 'Assigned corrective safety control.',
      assignedTo: assignedTo.trim(),
      escalationOwner: escalationOwner.trim() || activeSite.siteSupervisor,
      dueDate,
      priority,
      status: 'Open',
      escalatedAt: null,
      closedAt: null,
      verificationNotes: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onCreateAction(item);
    setShowCreateModal(false);
    setTitle('');
    setSourceRef('');
    setDescription('');
    setAssignedTo('');
    onNotify(`Assigned corrective action ${item.referenceCode} to ${item.assignedTo}.`);
  };

  const handleEscalateAction = (item: CorrectiveActionItem) => {
    const nowIso = new Date().toISOString();
    onUpdateAction({
      ...item,
      status: 'Escalated',
      escalatedAt: nowIso,
      updatedAt: nowIso,
    });
    onNotify(`Escalated ${item.referenceCode} to ${item.escalationOwner}.`);
  };

  const handleVerifyCloseAction = (item: CorrectiveActionItem) => {
    const nowIso = new Date().toISOString();
    onUpdateAction({
      ...item,
      status: 'Verified Closed',
      closedAt: nowIso,
      verificationNotes: 'Control verified effective on site.',
      updatedAt: nowIso,
    });
    onNotify(`Verified closure of ${item.referenceCode}.`);
  };

  const handleDownloadExecutivePdfPack = () => {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const accent = store.branding.accentColor || '#C2410C';

    // Executive Banner
    pdf.setFillColor(accent);
    pdf.rect(0, 0, pageW, 30, 'F');
    pdf.setTextColor('#FFFFFF');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(16);
    pdf.text(store.branding.companyName, 14, 13);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.text('EXECUTIVE MULTI-SITE WHS COMPLIANCE PACK', 14, 21);
    pdf.text(`Generated: ${new Date().toISOString().slice(0, 10)}`, pageW - 14, 21, {
      align: 'right',
    });

    // Executive KPIs
    let y = 40;
    pdf.setTextColor('#0F172A');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.text('1. Portfolio Compliance Summary', 14, y);
    y += 7;

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.text(
      `Active Sites: ${store.sites.length}   |   Portfolio Score: ${orgComplianceAvg}%   |   Overdue Actions: ${overdueCount}   |   Expired/Expiring Cards: ${allExpiryAlerts.length}`,
      14,
      y
    );
    y += 10;

    // Site Comparison Table
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text('2. Multi-Site Performance Breakdown', 14, y);
    y += 6;

    pdf.setFillColor('#F1F5F9');
    pdf.rect(14, y, pageW - 28, 7, 'F');
    pdf.setFontSize(8.5);
    pdf.text('Site Name', 16, y + 4.8);
    pdf.text('Open Inc.', 95, y + 4.8);
    pdf.text('High Haz.', 115, y + 4.8);
    pdf.text('Overdue CAPA', 135, y + 4.8);
    pdf.text('Card Alerts', 160, y + 4.8);
    pdf.text('Score', 184, y + 4.8);
    y += 10;

    pdf.setFont('helvetica', 'normal');
    for (const row of siteAnalytics) {
      pdf.text(row.site.name.slice(0, 42), 16, y);
      pdf.text(String(row.openIncidents), 98, y);
      pdf.text(String(row.highHazards), 118, y);
      pdf.text(String(row.overdueActions), 140, y);
      pdf.text(`${row.expiredCards} exp / ${row.expiringSoonCards} soon`, 158, y);
      pdf.setFont('helvetica', 'bold');
      pdf.text(`${row.complianceScore}%`, 184, y);
      pdf.setFont('helvetica', 'normal');
      y += 6.5;
    }

    // Section 3: Credential Expiry Risks
    y += 6;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text('3. White Card & Trade Licence Renewals (Expired / <= 30 Days)', 14, y);
    y += 7;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    if (allExpiryAlerts.length === 0) {
      pdf.text('All worker White Cards, trade licences, and inductions are current.', 14, y);
      y += 6;
    } else {
      for (const alert of allExpiryAlerts.slice(0, 10)) {
        pdf.setTextColor(alert.status === 'expired' ? '#B91C1C' : '#92400E');
        pdf.text(
          `[${alert.status === 'expired' ? 'EXPIRED' : 'EXPIRING'}] ${alert.workerName} (${alert.credentialType} ${alert.cardNumber}) — ${alert.label} · ${alert.siteName}`,
          14,
          y
        );
        y += 5.5;
      }
      pdf.setTextColor('#0F172A');
    }

    // Section 4: Open & Escalated Corrective Actions
    y += 6;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text('4. Open & Escalated Corrective Actions', 14, y);
    y += 7;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    const openList = store.correctiveActions.filter((a) => a.status !== 'Verified Closed');
    for (const act of openList.slice(0, 10)) {
      const esc = getActionEscalationState(act);
      pdf.text(
        `${act.referenceCode} [${act.priority}] ${act.title.slice(0, 52)} — Due ${act.dueDate} (${esc.label}) · Owner: ${act.assignedTo}`,
        14,
        y
      );
      y += 5.5;
    }

    pdf.save(`executive-whs-compliance-pack-${new Date().toISOString().slice(0, 10)}.pdf`);
    onNotify('Downloaded Executive Multi-Site Compliance PDF Pack.');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Corrective Actions &amp; Executive Compliance
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track safety action due dates with automatic escalations and export multi-site
            compliance analytics for directors and clients.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-1 bg-slate-100 border border-slate-200 rounded-md">
            <button
              type="button"
              onClick={() => setActiveTab('actions')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                activeTab === 'actions'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Actions &amp; Escalations ({openActionsCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('analytics')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                activeTab === 'analytics'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Multi-Site Analytics
            </button>
          </div>
          <button
            type="button"
            onClick={handleDownloadExecutivePdfPack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
          >
            <FileDown className="h-3.5 w-3.5 text-orange-400" />
            Executive PDF Pack
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Portfolio Compliance Score</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {orgComplianceAvg}%
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Across {store.sites.length} active job sites
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Overdue Actions</div>
          <div
            className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
              overdueCount > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {overdueCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Past due date escalation</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Escalated to Management</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-orange-700">
            {escalatedCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Active management follow-up</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Credential Renewal Alerts</div>
          <div
            className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
              allExpiryAlerts.length > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {allExpiryAlerts.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Expired or within 30 days</div>
        </div>
      </div>

      {/* TAB 1: CORRECTIVE ACTIONS & ESCALATIONS */}
      {activeTab === 'actions' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search CAPA #, owner, or title..."
                  className="w-60 rounded-md border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-orange-600 focus:outline-none"
                />
              </div>
              <div className="inline-flex p-0.5 bg-slate-100 border border-slate-200 rounded-md">
                <button
                  type="button"
                  onClick={() => setSiteScope('all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded ${
                    siteScope === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  All Sites
                </button>
                <button
                  type="button"
                  onClick={() => setSiteScope('active')}
                  className={`px-2.5 py-1 text-xs font-medium rounded ${
                    siteScope === 'active'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  {activeSite.projectCode} Only
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Assign Action
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Ref &amp; Priority</th>
                  <th className="py-3 px-4">Corrective Action</th>
                  <th className="py-3 px-4">Owner &amp; Escalation</th>
                  <th className="py-3 px-4">Due Date &amp; Status</th>
                  <th className="py-3 px-4 text-right">Workflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {scopedActions.map((act) => {
                  const esc = getActionEscalationState(act);
                  const siteName = siteMap.get(act.siteId)?.name ?? 'Site';
                  return (
                    <tr key={act.id} className={`hover:bg-slate-50 transition-colors ${esc.rowClass}`}>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-900">
                          {act.referenceCode}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {act.priority} · {act.sourceType}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{act.title}</div>
                        <div className="text-slate-500 mt-0.5">
                          {siteName} · Ref {act.sourceRef}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{act.assignedTo}</div>
                        <div className="text-[11px] text-slate-500">
                          Escalates to: {act.escalationOwner}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono tabular-nums text-slate-900">
                          {formatDateShort(act.dueDate)}
                        </div>
                        <div className={`text-[11px] flex items-center gap-1 mt-0.5 ${esc.textClass}`}>
                          {esc.level === 'critical-overdue' || esc.level === 'overdue' ? (
                            <AlertOctagon className="h-3 w-3 shrink-0" />
                          ) : esc.level === 'due-soon' ? (
                            <Clock className="h-3 w-3 shrink-0" />
                          ) : esc.level === 'closed' ? (
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                          ) : null}
                          <span>{esc.label}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {act.status === 'Verified Closed' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Closed
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {act.status !== 'Escalated' && (
                              <button
                                type="button"
                                onClick={() => handleEscalateAction(act)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-orange-800 bg-white border border-orange-300 hover:bg-orange-50 rounded"
                              >
                                <Flame className="h-3 w-3" />
                                Escalate
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleVerifyCloseAction(act)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Verify Close
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2: EXECUTIVE MULTI-SITE COMPLIANCE ANALYTICS */}
      {activeTab === 'analytics' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-orange-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                Multi-Site Compliance Scoreboard
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Click any site to switch active workspace
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Job Site</th>
                  <th className="py-3 px-4">Open Incidents</th>
                  <th className="py-3 px-4">High/Extreme Hazards</th>
                  <th className="py-3 px-4">Overdue CAPAs</th>
                  <th className="py-3 px-4">Licence Alerts</th>
                  <th className="py-3 px-4">Inductions &amp; Talks</th>
                  <th className="py-3 px-4">Compliance Health</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {siteAnalytics.map((row) => (
                  <tr
                    key={row.site.id}
                    onClick={() => {
                      onSelectSite(row.site.id);
                      onNotify(`Switched active site to ${row.site.name}.`);
                    }}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{row.site.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {row.site.projectCode} · {row.site.siteSupervisor}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-slate-800">
                      {row.openIncidents}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-orange-700 font-semibold">
                      {row.highHazards}
                    </td>
                    <td
                      className={`py-3.5 px-4 font-mono tabular-nums font-semibold ${
                        row.overdueActions > 0 ? 'text-red-700' : 'text-slate-700'
                      }`}
                    >
                      {row.overdueActions}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums">
                      <span className={row.expiredCards > 0 ? 'text-red-700 font-semibold' : 'text-slate-600'}>
                        {row.expiredCards} expired
                      </span>
                      <span className="text-slate-400"> · </span>
                      <span
                        className={
                          row.expiringSoonCards > 0 ? 'text-amber-700 font-semibold' : 'text-slate-600'
                        }
                      >
                        {row.expiringSoonCards} ≤30d
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-slate-700">
                      {row.inductions} ind · {row.talks} talks
                    </td>
                    <td className="py-3.5 px-4 min-w-[160px]">
                      <div className="flex items-center gap-2.5">
                        <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full ${
                              row.complianceScore >= 85
                                ? 'bg-emerald-600'
                                : row.complianceScore >= 70
                                  ? 'bg-amber-500'
                                  : 'bg-red-600'
                            }`}
                            style={{ width: `${row.complianceScore}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums font-bold text-slate-900 w-10 text-right">
                          {row.complianceScore}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* CREATE CORRECTIVE ACTION MODAL */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px] no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Assign Corrective Action ({activeSite.projectCode})
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateAction} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Action Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Install guardrail mesh along Level 14 void"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Source</label>
                  <select
                    value={sourceType}
                    onChange={(e) =>
                      setSourceType(e.target.value as CorrectiveActionItem['sourceType'])
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  >
                    <option value="Hazard">Hazard</option>
                    <option value="Incident">Incident</option>
                    <option value="Checklist">Checklist</option>
                    <option value="HR Audit">HR Audit</option>
                    <option value="Toolbox Talk">Toolbox Talk</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as CorrectiveActionPriority)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assigned Owner *
                  </label>
                  <input
                    type="text"
                    required
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    placeholder="Person responsible"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Escalation Contact
                  </label>
                  <input
                    type="text"
                    value={escalationOwner}
                    onChange={(e) => setEscalationOwner(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Linked Record Ref
                  </label>
                  <input
                    type="text"
                    value={sourceRef}
                    onChange={(e) => setSourceRef(e.target.value)}
                    placeholder="e.g. HAZ-2026-041"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Control Details
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the required safety control and verification standard..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md"
                >
                  Create Action
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
