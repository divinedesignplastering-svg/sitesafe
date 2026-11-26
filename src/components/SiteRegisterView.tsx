import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  FileText,
  LogOut,
  PhoneCall,
  QrCode,
  Save,
  Smartphone,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  CompanyBranding,
  EmergencyPlan,
  HazardItem,
  Site,
  WorkerSignOn,
} from '../types/ohs';
import { formatDateTime, generateId } from '../utils/ohsHelpers';
import { exportSiteEmergencyAndHazardReportPdfAsync } from '../utils/pdfLoader';
import { PRIVACY_COLLECTION_NOTICE } from '../utils/whsCompliance';
import { QrTargetMode, SiteQrCodeModal, buildSiteQrUrl } from './SiteQrCodeModal';

interface SiteRegisterViewProps {
  site: Site;
  sites: Site[];
  branding: CompanyBranding;
  hazards: HazardItem[];
  signOns: WorkerSignOn[];
  onSignInWorker: (record: WorkerSignOn) => void;
  onSignOutWorker: (recordId: string) => void;
  onUpdateEmergencyPlan: (siteId: string, plan: EmergencyPlan) => void;
  onPreviewMobileSignOn: (siteId: string, mode: QrTargetMode) => void;
  onNotify: (message: string) => void;
}

export const SiteRegisterView: React.FC<SiteRegisterViewProps> = ({
  site,
  sites,
  branding,
  hazards,
  signOns,
  onSignInWorker,
  onSignOutWorker,
  onUpdateEmergencyPlan,
  onPreviewMobileSignOn,
  onNotify,
}) => {
  const [filterMode, setFilterMode] = useState<'on-site' | 'all'>('on-site');
  const [workerName, setWorkerName] = useState('');
  const [company, setCompany] = useState('');
  const [trade, setTrade] = useState('');
  const [inductionNumber, setInductionNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [editingPlan, setEditingPlan] = useState(false);
  const [planDraft, setPlanDraft] = useState<EmergencyPlan>(site.emergencyPlan);
  const [showQrModal, setShowQrModal] = useState(false);
  const [inlineQrUrl, setInlineQrUrl] = useState('');
  const [copiedInline, setCopiedInline] = useState(false);

  const siteSignOnUrl = useMemo(() => buildSiteQrUrl(site, 'mobile-signon'), [site]);

  useEffect(() => {
    setPlanDraft(site.emergencyPlan);
    setEditingPlan(false);
  }, [site.id, site.emergencyPlan]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(siteSignOnUrl, {
      errorCorrectionLevel: 'H',
      margin: 1,
      width: 280,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setInlineQrUrl(url);
      })
      .catch(() => {
        if (active) setInlineQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [siteSignOnUrl]);

  const handleCopyInlineLink = async () => {
    try {
      await navigator.clipboard.writeText(siteSignOnUrl);
      setCopiedInline(true);
      window.setTimeout(() => setCopiedInline(false), 2000);
      onNotify(`Copied mobile sign-on link for ${site.name}.`);
    } catch {
      onNotify('Open the QR Poster modal to view and copy the sign-on link.');
    }
  };

  const onSiteCount = signOns.filter((s) => s.signedOutAt === null).length;
  const visibleSignOns =
    filterMode === 'on-site' ? signOns.filter((s) => s.signedOutAt === null) : signOns;

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerName.trim() || !company.trim()) return;
    if (!privacyConsent) {
      onNotify('Confirm the APP 5 Privacy Collection Notice before signing the worker onto site.');
      return;
    }
    const nowIso = new Date().toISOString();
    const record: WorkerSignOn = {
      id: generateId('sig'),
      siteId: site.id,
      workerName: workerName.trim(),
      company: company.trim(),
      trade: trade.trim() || 'General Trade',
      inductionNumber: inductionNumber.trim() || 'IND-PENDING',
      phone: phone.trim() || '—',
      signedInAt: nowIso,
      signedOutAt: null,
      inductionVerified: Boolean(inductionNumber.trim()),
      privacyConsentAccepted: true,
      privacyConsentAt: nowIso,
    };
    onSignInWorker(record);
    setWorkerName('');
    setCompany('');
    setTrade('');
    setInductionNumber('');
    setPhone('');
    setPrivacyConsent(false);
    onNotify(`${record.workerName} signed on to ${site.name}.`);
  };

  const handleSavePlan = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateEmergencyPlan(site.id, planDraft);
    setEditingPlan(false);
    onNotify('Site Emergency Plan updated.');
  };

  const handleExportEmergencyHazardPdf = async () => {
    try {
      const filename = await exportSiteEmergencyAndHazardReportPdfAsync(site, hazards, branding, {
        workersOnSiteCount: onSiteCount,
      });
      onNotify(`Downloaded Emergency Plan & Active Hazard Summary PDF (${filename}).`);
    } catch {
      onNotify('Could not generate Emergency Plan & Hazard PDF. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Site Sign-On Register &amp; Emergency Plan
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track live personnel attendance for emergency muster rolls, generate site QR check-in codes,
            and maintain emergency response contacts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportEmergencyHazardPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" />
            Emergency &amp; Hazards PDF
          </button>
          <button
            type="button"
            onClick={() => onPreviewMobileSignOn(site.id, 'mobile-signon')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
          >
            <Smartphone className="h-3.5 w-3.5 text-slate-500" />
            Mobile Sign-On View
          </button>
          <button
            type="button"
            onClick={() => setShowQrModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
          >
            <QrCode className="h-3.5 w-3.5 text-orange-400" />
            Site QR Poster
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Sign-On Register */}
        <div className="xl:col-span-8 space-y-6">
          {/* Quick Worker Sign-In Form */}
          <form
            onSubmit={handleSignIn}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Sign Worker onto Site</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verify site induction number prior to granting work zone access
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-700 font-semibold">
                {onSiteCount} currently on site
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={workerName}
                onChange={(e) => setWorkerName(e.target.value)}
                placeholder="Full name *"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
              />
              <input
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Company / Contractor *"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
              />
              <input
                type="text"
                value={trade}
                onChange={(e) => setTrade(e.target.value)}
                placeholder="Trade / Role"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
              />
              <input
                type="text"
                value={inductionNumber}
                onChange={(e) => setInductionNumber(e.target.value)}
                placeholder="Induction / White Card #"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
              />
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Mobile phone"
                className="rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!privacyConsent}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 disabled:opacity-50 disabled:cursor-not-allowed rounded-md whitespace-nowrap"
              >
                <UserPlus className="h-4 w-4" />
                Sign In Worker
              </button>
            </div>
            <label className="flex items-start gap-2.5 p-3 rounded-md border border-slate-200 bg-slate-50 text-[11px] text-slate-600 leading-relaxed cursor-pointer">
              <input
                type="checkbox"
                checked={privacyConsent}
                onChange={(e) => setPrivacyConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-orange-700 focus:ring-orange-600 shrink-0"
              />
              <span>
                <span className="font-semibold text-slate-800">APP 5 Privacy Acknowledgement:</span>{' '}
                Worker has been advised of the site Privacy Collection Notice — {PRIVACY_COLLECTION_NOTICE}
              </span>
            </label>
          </form>

          {/* Attendance Table */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-slate-500" />
                <h2 className="text-sm font-semibold text-slate-900">Daily Attendance & Muster Roll</h2>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setFilterMode('on-site')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filterMode === 'on-site' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  On Site ({onSiteCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filterMode === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Today ({signOns.length})
                </button>
              </div>
            </div>

            {visibleSignOns.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No workers match this attendance filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Worker & Company</th>
                      <th className="py-3 px-4">Trade</th>
                      <th className="py-3 px-4">Induction #</th>
                      <th className="py-3 px-4">Signed In</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {visibleSignOns.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{row.workerName}</div>
                          <div className="text-xs text-slate-500">
                            {row.company} · <span className="font-mono">{row.phone}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700">{row.trade}</td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-700 whitespace-nowrap">
                          {row.inductionNumber}
                          <span className={`block font-sans ${row.inductionVerified ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {row.inductionVerified ? 'Verified' : 'Check induction'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-600 whitespace-nowrap tabular-nums">
                          {formatDateTime(row.signedInAt)}
                          {row.signedOutAt && (
                            <span className="block text-slate-400">
                              Out: {formatDateTime(row.signedOutAt)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {row.signedOutAt === null ? (
                            <button
                              type="button"
                              onClick={() => {
                                onSignOutWorker(row.id);
                                onNotify(`${row.workerName} signed out of site.`);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md"
                            >
                              <LogOut className="h-3.5 w-3.5" />
                              Sign Out
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                              <Check className="h-3.5 w-3.5" />
                              Signed Out
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Right: Site Mobile QR Sign-On Card + Site Emergency Plan */}
        <div className="xl:col-span-4 space-y-6">
          {/* Site-Specific QR Code Quick Card */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-orange-700" />
                <h2 className="text-base font-semibold text-slate-900">Mobile Gate QR Code</h2>
              </div>
              <span className="font-mono text-[11px] font-semibold text-slate-500">
                {site.projectCode}
              </span>
            </div>

            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="p-2 bg-white border border-slate-200 rounded-lg hover:border-orange-400 transition-colors shrink-0"
                title="Open full QR Gate Poster & download options"
              >
                {inlineQrUrl ? (
                  <img
                    src={inlineQrUrl}
                    alt={`Mobile sign-on QR code for ${site.name}`}
                    className="h-24 w-24 object-contain"
                  />
                ) : (
                  <div className="h-24 w-24 flex items-center justify-center text-[11px] text-slate-400">
                    Loading...
                  </div>
                )}
              </button>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-xs font-semibold text-slate-900 leading-snug">
                  Workers scan to sign on directly from mobile
                </p>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Unique link for <span className="font-medium text-slate-700">{site.name}</span>.
                  Download an A4 gate poster or switch sites inside the QR studio.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowQrModal(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap"
              >
                <QrCode className="h-3.5 w-3.5" />
                Poster &amp; All Sites
              </button>
              <button
                type="button"
                onClick={() => void handleCopyInlineLink()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
              >
                {copiedInline ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    Copied Link
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Link
                  </>
                )}
              </button>
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-red-700" />
                <h2 className="text-base font-semibold text-slate-900">Site Emergency Plan</h2>
              </div>
            <button
              type="button"
              onClick={() => setEditingPlan((v) => !v)}
              className="text-xs font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap"
            >
              {editingPlan ? 'Cancel' : 'Edit Contacts'}
            </button>
          </div>

          {editingPlan ? (
            <form onSubmit={handleSavePlan} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Emergency Assembly Point</label>
                <input
                  type="text"
                  value={planDraft.assemblyPoint}
                  onChange={(e) => setPlanDraft({ ...planDraft, assemblyPoint: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Site Manager</label>
                  <input
                    type="text"
                    value={planDraft.siteManager}
                    onChange={(e) => setPlanDraft({ ...planDraft, siteManager: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Site Manager Phone</label>
                  <input
                    type="tel"
                    value={planDraft.siteManagerPhone}
                    onChange={(e) => setPlanDraft({ ...planDraft, siteManagerPhone: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">First Aid Officer</label>
                  <input
                    type="text"
                    value={planDraft.firstAidOfficer}
                    onChange={(e) => setPlanDraft({ ...planDraft, firstAidOfficer: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">First Aid Phone</label>
                  <input
                    type="tel"
                    value={planDraft.firstAidPhone}
                    onChange={(e) => setPlanDraft({ ...planDraft, firstAidPhone: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Fire Warden</label>
                  <input
                    type="text"
                    value={planDraft.fireWarden}
                    onChange={(e) => setPlanDraft({ ...planDraft, fireWarden: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Warden Phone</label>
                  <input
                    type="tel"
                    value={planDraft.fireWardenPhone}
                    onChange={(e) => setPlanDraft({ ...planDraft, fireWardenPhone: e.target.value })}
                    className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nearest Hospital</label>
                <input
                  type="text"
                  value={planDraft.nearestHospital}
                  onChange={(e) => setPlanDraft({ ...planDraft, nearestHospital: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-slate-900"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Evacuation Procedure</label>
                <textarea
                  rows={3}
                  value={planDraft.evacuationNotes}
                  onChange={(e) => setPlanDraft({ ...planDraft, evacuationNotes: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-slate-900"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md"
              >
                <Save className="h-3.5 w-3.5" />
                Save Emergency Plan
              </button>
            </form>
          ) : (
            <div className="mt-4 space-y-4">
              {/* Mobile-Optimized Quick-Dial Emergency Action Buttons */}
              <div className="space-y-2" aria-label="Quick-dial emergency contacts">
                <p className="text-[11px] font-semibold text-slate-500">
                  Quick-Dial Emergency Contacts
                </p>
                {(() => {
                  const extractDialNumber = (raw: string) => {
                    const match = raw.match(/[\d+][\d\s-]{2,}/);
                    return match ? match[0].replace(/[\s-]/g, '') : '';
                  };
                  const emergencyDial = extractDialNumber(site.emergencyPlan.emergencyNumber) || '000';
                  const quickContacts = [
                    {
                      role: 'Emergency Services',
                      name: site.emergencyPlan.emergencyNumber,
                      phone: emergencyDial,
                      primary: true,
                    },
                    {
                      role: 'Site Manager',
                      name: site.emergencyPlan.siteManager,
                      phone: extractDialNumber(site.emergencyPlan.siteManagerPhone),
                      displayPhone: site.emergencyPlan.siteManagerPhone,
                      primary: false,
                    },
                    {
                      role: 'First Aid Officer',
                      name: site.emergencyPlan.firstAidOfficer,
                      phone: extractDialNumber(site.emergencyPlan.firstAidPhone),
                      displayPhone: site.emergencyPlan.firstAidPhone,
                      primary: false,
                    },
                    {
                      role: 'Fire / Evacuation Warden',
                      name: site.emergencyPlan.fireWarden,
                      phone: extractDialNumber(site.emergencyPlan.fireWardenPhone),
                      displayPhone: site.emergencyPlan.fireWardenPhone,
                      primary: false,
                    },
                  ];

                  return (
                    <div className="space-y-2">
                      {quickContacts.map((contact) => {
                        const hasPhone = Boolean(contact.phone);
                        return (
                          <div
                            key={contact.role}
                            className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2.5 ${
                              contact.primary
                                ? 'border-red-200 bg-red-50/70'
                                : 'border-slate-200 bg-slate-50/70'
                            }`}
                          >
                            <div className="min-w-0">
                              <p
                                className={`text-[11px] font-medium ${
                                  contact.primary ? 'text-red-700' : 'text-slate-500'
                                }`}
                              >
                                {contact.role}
                              </p>
                              <p className="text-xs font-semibold text-slate-900 truncate">
                                {contact.name}
                              </p>
                              {contact.displayPhone && (
                                <p className="text-[11px] font-mono text-slate-600 tabular-nums">
                                  {contact.displayPhone}
                                </p>
                              )}
                            </div>
                            {hasPhone ? (
                              <a
                                href={`tel:${contact.phone}`}
                                aria-label={`Call ${contact.role}: ${contact.name}`}
                                className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                  contact.primary
                                    ? 'bg-red-700 text-white hover:bg-red-800'
                                    : 'bg-slate-900 text-white hover:bg-slate-800'
                                }`}
                              >
                                <PhoneCall className="h-3.5 w-3.5" />
                                Call
                              </a>
                            ) : (
                              <span className="text-[11px] text-slate-400 whitespace-nowrap">
                                No number
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              <dl className="space-y-3 text-xs pt-2 border-t border-slate-200">
                <div className="pb-2.5 border-b border-slate-100">
                  <dt className="text-slate-500">Notifiable Incident Regulator</dt>
                  <dd className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">
                      {site.emergencyPlan.regulatorHotline}
                    </span>
                    {(() => {
                      const regMatch = site.emergencyPlan.regulatorHotline.match(/[\d\s-]{6,}/);
                      const regDigits = regMatch ? regMatch[0].replace(/[\s-]/g, '') : '';
                      return regDigits ? (
                        <a
                          href={`tel:${regDigits}`}
                          className="text-orange-700 hover:text-orange-800 font-medium whitespace-nowrap"
                        >
                          Dial
                        </a>
                      ) : null;
                    })()}
                  </dd>
                </div>
                <div className="pb-2.5 border-b border-slate-100">
                  <dt className="text-slate-500">Assembly Point</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {site.emergencyPlan.assemblyPoint}
                  </dd>
                </div>
                <div className="pb-2.5 border-b border-slate-100">
                  <dt className="text-slate-500">Nearest Emergency Hospital</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">
                    {site.emergencyPlan.nearestHospital}
                  </dd>
                  <dd className="text-slate-500 mt-0.5">{site.emergencyPlan.hospitalAddress}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Evacuation Protocol</dt>
                  <dd className="mt-1 text-slate-700 leading-relaxed">
                    {site.emergencyPlan.evacuationNotes}
                  </dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={handleExportEmergencyHazardPdf}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-md"
              >
                <FileText className="h-3.5 w-3.5 text-orange-700" />
                Export Printable Emergency &amp; Hazard PDF
              </button>
            </div>
          )}
        </section>
        </div>
      </div>

      {showQrModal && (
        <SiteQrCodeModal
          sites={sites}
          initialSiteId={site.id}
          branding={branding}
          onClose={() => setShowQrModal(false)}
          onPreviewMobileSignOn={onPreviewMobileSignOn}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
