import React, { useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  CheckCircle2,
  LogOut,
  MapPin,
  PhoneCall,
  Search,
  ShieldAlert,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { CompanyBranding, Site, WorkerSignOn } from '../types/ohs';
import { formatDateTime, generateId } from '../utils/ohsHelpers';
import { getJurisdictionProfile, PRIVACY_COLLECTION_NOTICE } from '../utils/whsCompliance';

interface MobileSignOnViewProps {
  site: Site;
  branding: CompanyBranding;
  signOns: WorkerSignOn[];
  onSignInWorker: (record: WorkerSignOn) => void;
  onSignOutWorker: (recordId: string) => void;
  onOpenInduction: () => void;
  onExitMobileMode: () => void;
  onNotify: (message: string) => void;
}

export const MobileSignOnView: React.FC<MobileSignOnViewProps> = ({
  site,
  branding,
  signOns,
  onSignInWorker,
  onSignOutWorker,
  onOpenInduction,
  onExitMobileMode,
  onNotify,
}) => {
  const [tab, setTab] = useState<'sign-in' | 'sign-out'>('sign-in');
  const [workerName, setWorkerName] = useState('');
  const [company, setCompany] = useState('');
  const [trade, setTrade] = useState('');
  const [inductionNumber, setInductionNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [ppeConfirmed, setPpeConfirmed] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [justSignedIn, setJustSignedIn] = useState<WorkerSignOn | null>(null);
  const [searchOut, setSearchOut] = useState('');

  const accent = branding.accentColor || '#C2410C';
  const jurisdiction = getJurisdictionProfile(site.jurisdiction);
  const activeOnSite = signOns.filter((s) => s.signedOutAt === null);
  const trimmedSearchOut = searchOut.trim().toLowerCase();
  const filteredActive =
    trimmedSearchOut.length >= 3
      ? activeOnSite.filter(
          (s) =>
            s.workerName.toLowerCase().includes(trimmedSearchOut) ||
            s.inductionNumber.toLowerCase().includes(trimmedSearchOut)
        )
      : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerName.trim() || !company.trim() || !ppeConfirmed || !privacyConsent) return;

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
    setJustSignedIn(record);
    setWorkerName('');
    setCompany('');
    setTrade('');
    setInductionNumber('');
    setPhone('');
    setPpeConfirmed(false);
    setPrivacyConsent(false);
    onNotify(`${record.workerName} signed on to ${site.name}.`);
  };

  const formatTelHref = (raw: string) => {
    const cleaned = raw.replace(/[^+\d]/g, '');
    return cleaned ? `tel:${cleaned}` : undefined;
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      {/* Branded Mobile Header */}
      <header
        className="text-white px-4 py-4 shadow-sm"
        style={{ backgroundColor: accent }}
      >
        <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {branding.logoDataUrl ? (
              <div className="h-10 w-10 rounded-md bg-white p-1 flex items-center justify-center shrink-0">
                <img
                  src={branding.logoDataUrl}
                  alt={`${branding.companyName} logo`}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            ) : (
              <div className="h-10 w-10 rounded-md bg-white/15 border border-white/25 flex items-center justify-center font-display font-bold text-sm shrink-0">
                SG
              </div>
            )}
            <div className="min-w-0">
              <div className="text-xs text-white/85 font-medium truncate">
                {branding.companyName}
              </div>
              <h1 className="text-base font-bold tracking-tight truncate">
                Mobile Site Sign-On
              </h1>
            </div>
          </div>
          <span className="font-mono text-xs bg-black/20 px-2.5 py-1 rounded shrink-0">
            {site.projectCode}
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-lg mx-auto px-4 py-5 space-y-4">
        {/* Active Site Identification Card */}
        <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                <span>Active Job Site</span>
              </div>
              <h2 className="text-base font-bold text-slate-900 mt-0.5">{site.name}</h2>
            </div>
            <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 shrink-0">
              {activeOnSite.length} on site
            </span>
          </div>
          <div className="flex items-start gap-1.5 text-xs text-slate-600">
            <MapPin className="h-3.5 w-3.5 text-slate-400 mt-0.5 shrink-0" />
            <span>{site.address}</span>
          </div>
          <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">Assembly Point:</span>{' '}
            {site.emergencyPlan.assemblyPoint}
          </div>
        </section>

        {/* Sign-In / Sign-Out Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/80 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setTab('sign-in');
              setJustSignedIn(null);
            }}
            className={`py-2.5 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'sign-in'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            Sign In to Site
          </button>
          <button
            type="button"
            onClick={() => setTab('sign-out')}
            className={`py-2.5 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'sign-out'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LogOut className="h-4 w-4" />
            Sign Out ({activeOnSite.length})
          </button>
        </div>

        {/* TAB: SIGN IN */}
        {tab === 'sign-in' && (
          <>
            {justSignedIn ? (
              <section className="bg-white border border-emerald-200 rounded-lg p-6 text-center space-y-4">
                <div className="h-12 w-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="h-6 w-6 text-emerald-700" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">You Are Signed On</h3>
                  <p className="text-xs text-slate-600 mt-1">
                    {justSignedIn.workerName} ({justSignedIn.company}) is now recorded on the live
                    muster roll for <strong>{site.name}</strong>.
                  </p>
                </div>

                <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 text-left text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Time Signed In</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatDateTime(justSignedIn.signedInAt)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Induction / White Card</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {justSignedIn.inductionNumber}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Emergency Muster</span>
                    <span className="font-medium text-slate-900 text-right">
                      {site.emergencyPlan.assemblyPoint}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setJustSignedIn(null)}
                    className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md"
                  >
                    Sign On Another Worker
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('sign-out')}
                    className="w-full py-2.5 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                  >
                    View Live Attendance / Sign Out
                  </button>
                </div>
              </section>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
              >
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Worker Arrival Details</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Complete before entering the active work zone
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={workerName}
                      onChange={(e) => setWorkerName(e.target.value)}
                      placeholder="e.g. Jordan Patel"
                      className="w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm focus:border-orange-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Company / Contractor *
                    </label>
                    <input
                      type="text"
                      required
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="e.g. Apex Electrical"
                      className="w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm focus:border-orange-600 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Trade / Role
                      </label>
                      <input
                        type="text"
                        value={trade}
                        onChange={(e) => setTrade(e.target.value)}
                        placeholder="e.g. Plasterer, Visitor"
                        className="w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm focus:border-orange-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Mobile Phone
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="04XX XXX XXX"
                        className="w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm font-mono focus:border-orange-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Site Induction / White Card #
                    </label>
                    <input
                      type="text"
                      value={inductionNumber}
                      onChange={(e) => setInductionNumber(e.target.value)}
                      placeholder="e.g. IND-2026-0408 or CGI-8841209"
                      className="w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm font-mono focus:border-orange-600 focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-md bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={ppeConfirmed}
                    onChange={(e) => setPpeConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-orange-700 focus:ring-orange-600"
                  />
                  <span className="text-xs text-slate-700 leading-relaxed">
                    I confirm I am fit for work, wearing mandatory site PPE, have completed the site
                    induction, and know the emergency assembly point.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-md bg-slate-50 border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={privacyConsent}
                    onChange={(e) => setPrivacyConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-orange-700 focus:ring-orange-600"
                  />
                  <span className="text-[11px] text-slate-600 leading-relaxed">
                    {PRIVACY_COLLECTION_NOTICE}
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={!workerName.trim() || !company.trim() || !ppeConfirmed || !privacyConsent}
                  className="w-full py-3 px-4 text-sm font-semibold text-white bg-orange-700 hover:bg-orange-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-md flex items-center justify-center gap-2"
                >
                  <UserCheck className="h-4 w-4" />
                  Sign On to {site.projectCode}
                </button>

                <div className="pt-2 border-t border-slate-100 text-center">
                  <button
                    type="button"
                    onClick={onOpenInduction}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-700 hover:text-orange-800"
                  >
                    <BadgeCheck className="h-3.5 w-3.5" />
                    First time on this site? Complete Digital Site Induction
                  </button>
                </div>
              </form>
            )}
          </>
        )}

        {/* TAB: SIGN OUT */}
        {tab === 'sign-out' && (
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-2.5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Privacy-Protected Sign-Out Lookup
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  To protect worker privacy (APP 11), enter at least 3 characters of your name or induction number to locate your own entry.
                </p>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchOut}
                  onChange={(e) => setSearchOut(e.target.value)}
                  placeholder="Type your full name or IND # (min. 3 chars)..."
                  className="w-full rounded-md border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>
            </div>

            {trimmedSearchOut.length < 3 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Enter your name or induction number above to sign out safely without viewing other workers&apos; details.
              </div>
            ) : filteredActive.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No active sign-on entry matched &ldquo;{searchOut}&rdquo;.
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {filteredActive.map((row) => (
                  <li
                    key={row.id}
                    className="px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {row.workerName}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        In {formatDateTime(row.signedInAt)} &middot; {row.inductionNumber}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSignOutWorker(row.id);
                        setSearchOut('');
                        onNotify(`${row.workerName} signed out of ${site.name}.`);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md shrink-0"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Mobile Quick-Dial Emergency Contacts */}
        <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-red-700">
            <ShieldAlert className="h-4 w-4" />
            <span>Emergency Quick-Dial — {site.projectCode}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {site.emergencyPlan.siteManagerPhone &&
              site.emergencyPlan.siteManagerPhone !== 'TBC' && (
                <a
                  href={formatTelHref(site.emergencyPlan.siteManagerPhone)}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs"
                >
                  <span className="truncate">
                    <span className="block text-slate-500 text-[11px]">Site Manager</span>
                    <span className="font-semibold text-slate-900">
                      {site.emergencyPlan.siteManager}
                    </span>
                  </span>
                  <PhoneCall className="h-4 w-4 text-emerald-700 shrink-0" />
                </a>
              )}
            {site.emergencyPlan.firstAidPhone &&
              site.emergencyPlan.firstAidPhone !== 'TBC' && (
                <a
                  href={formatTelHref(site.emergencyPlan.firstAidPhone)}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs"
                >
                  <span className="truncate">
                    <span className="block text-slate-500 text-[11px]">First Aid Officer</span>
                    <span className="font-semibold text-slate-900">
                      {site.emergencyPlan.firstAidOfficer}
                    </span>
                  </span>
                  <PhoneCall className="h-4 w-4 text-emerald-700 shrink-0" />
                </a>
              )}
          </div>
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600">
            <span>{jurisdiction.regulatorName} ({jurisdiction.code})</span>
            <a
              href={formatTelHref(jurisdiction.regulatorHotline)}
              className="font-mono font-semibold text-orange-700 hover:underline"
            >
              {jurisdiction.regulatorHotline}
            </a>
          </div>
        </section>

        {/* Supervisor Back Link */}
        <div className="pt-2 pb-6 text-center">
          <button
            type="button"
            onClick={onExitMobileMode}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Open Full SiteGuard OHS Dashboard
          </button>
        </div>
      </main>
    </div>
  );
};
