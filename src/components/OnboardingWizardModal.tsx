import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileDown,
  ImagePlus,
  QrCode,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { AustralianJurisdiction, CompanyBranding, Site } from '../types/ohs';
import { createSiteRecord } from '../utils/ohsHelpers';
import {
  exportGateQrPosterPdfAsync,
  exportSiteEmergencyAndHazardReportPdfAsync,
} from '../utils/pdfLoader';
import {
  AUSTRALIAN_JURISDICTIONS,
  JURISDICTION_CODES,
  getJurisdictionProfile,
} from '../utils/whsCompliance';
import { buildSiteQrUrl } from './SiteQrCodeModal';

interface OnboardingWizardModalProps {
  open: boolean;
  initialBranding: CompanyBranding;
  onComplete: (payload: { branding: CompanyBranding; initialSite: Site }) => void;
  onClose: () => void;
  onNotify: (message: string) => void;
}

export const OnboardingWizardModal: React.FC<OnboardingWizardModalProps> = ({
  open,
  initialBranding,
  onComplete,
  onClose,
  onNotify,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Company Identity & Logo
  const [companyName, setCompanyName] = useState(initialBranding.companyName || '');
  const [abnOrLicense, setAbnOrLicense] = useState(initialBranding.abnOrLicense || '');
  const [phone, setPhone] = useState(initialBranding.phone || '');
  const [email, setEmail] = useState(initialBranding.email || '');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(initialBranding.logoDataUrl ?? null);
  const [jurisdiction, setJurisdiction] = useState<AustralianJurisdiction>('NSW');

  // Step 2: First Active Site
  const [siteName, setSiteName] = useState('');
  const [projectCode, setProjectCode] = useState(`PRJ-${new Date().getFullYear()}-001`);
  const [siteAddress, setSiteAddress] = useState('');
  const [assemblyPoint, setAssemblyPoint] = useState('Main Site Entry Gate — Safe Muster Area');
  const [siteSupervisor, setSiteSupervisor] = useState(initialBranding.safetyContact || '');
  const [principalContractor, setPrincipalContractor] = useState('');

  // Step 3: Generated launch preview
  const [createdSite, setCreatedSite] = useState<Site | null>(null);
  const [preparedBranding, setPreparedBranding] = useState<CompanyBranding | null>(null);
  const [exportingEmergencyPdf, setExportingEmergencyPdf] = useState(false);
  const [exportingQrPdf, setExportingQrPdf] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(1);
      setCreatedSite(null);
      setPreparedBranding(null);
      setLogoDataUrl(initialBranding.logoDataUrl ?? null);
    }
  }, [open, initialBranding.logoDataUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const profile = getJurisdictionProfile(jurisdiction);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Please choose a PNG, JPG, or SVG image file for your logo.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onNotify('Logo image must be under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleProceedToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim()) return;
    setStep(2);
  };

  const handleCreateLaunchKit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteName.trim() || !siteAddress.trim()) return;

    const nextBranding: CompanyBranding = {
      ...initialBranding,
      companyName: companyName.trim(),
      abnOrLicense: abnOrLicense.trim() || initialBranding.abnOrLicense,
      phone: phone.trim() || initialBranding.phone,
      email: email.trim() || initialBranding.email,
      safetyContact: siteSupervisor.trim() || initialBranding.safetyContact,
      logoDataUrl,
    };

    const site = createSiteRecord({
      name: siteName,
      address: siteAddress,
      projectCode,
      jurisdiction,
      principalContractor: principalContractor.trim() || companyName.trim(),
      siteSupervisor: siteSupervisor.trim() || 'Site Supervisor',
      existingSiteCount: 0,
    });
    site.emergencyPlan.assemblyPoint =
      assemblyPoint.trim() || 'Main Site Entry Gate — Safe Muster Area';

    setPreparedBranding(nextBranding);
    setCreatedSite(site);
    setStep(3);
  };

  const handleDownloadStarterPdf = async () => {
    if (!createdSite || !preparedBranding || exportingEmergencyPdf) return;
    setExportingEmergencyPdf(true);
    try {
      const filename = await exportSiteEmergencyAndHazardReportPdfAsync(
        createdSite,
        [],
        preparedBranding,
        { workersOnSiteCount: 0 }
      );
      onNotify(`Downloaded site noticeboard PDF: ${filename}`);
    } catch {
      onNotify('Could not generate noticeboard PDF right now.');
    } finally {
      setExportingEmergencyPdf(false);
    }
  };

  const handleDownloadQrPoster = async () => {
    if (!createdSite || !preparedBranding || exportingQrPdf) return;
    setExportingQrPdf(true);
    try {
      const targetUrl = buildSiteQrUrl(createdSite, 'mobile-signon');
      const filename = await exportGateQrPosterPdfAsync({
        site: createdSite,
        branding: preparedBranding,
        targetUrl,
        targetMode: 'mobile-signon',
        gateLabel: 'Main Site Entry Gate',
      });
      onNotify(`Downloaded Gate QR Sign-On Poster: ${filename}`);
    } catch {
      onNotify('Could not generate Gate QR Poster right now.');
    } finally {
      setExportingQrPdf(false);
    }
  };

  const handleFinish = () => {
    if (!createdSite || !preparedBranding) return;
    onComplete({ branding: preparedBranding, initialSite: createdSite });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-wizard-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header & Step Progress */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-orange-700 font-mono tabular-nums">
              Company Onboarding · Step {step} of 3
            </p>
            <h2 id="onboarding-wizard-title" className="text-base font-semibold text-slate-900 mt-0.5">
              {step === 1
                ? 'Set Up Your Business Identity'
                : step === 2
                ? 'Configure Your First Live Job Site'
                : 'Your Site Launch Kit Is Ready'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close onboarding wizard"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto">
          {/* Step 1: Company Identity */}
          {step === 1 && (
            <form onSubmit={handleProceedToStep2} className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Your business name, logo, ABN, and Australian jurisdiction are applied automatically
                to every branded SWMS, SDS register, gate QR poster, and emergency plan PDF.
              </p>

              {/* Compact Logo Upload */}
              <div className="flex items-center justify-between gap-4 p-3 rounded-md bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-3 min-w-0">
                  {logoDataUrl ? (
                    <img
                      src={logoDataUrl}
                      alt="Uploaded company logo preview"
                      referrerPolicy="no-referrer"
                      className="h-11 w-11 rounded object-contain bg-white border border-slate-200 p-1 shrink-0"
                    />
                  ) : (
                    <div className="h-11 w-11 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                      <ImagePlus className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900">Company Logo (Optional)</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      PNG, JPG, or SVG under 2 MB · appears on PDF letterheads
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <label className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap">
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="sr-only"
                    />
                  </label>
                  {logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoDataUrl(null)}
                      aria-label="Remove uploaded logo"
                      className="p-1.5 text-slate-400 hover:text-red-700 rounded"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="ob-company" className="block text-xs font-medium text-slate-700 mb-1">
                  Business / Legal Name *
                </label>
                <input
                  id="ob-company"
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Apex Commercial Linings Pty Ltd"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ob-abn" className="block text-xs font-medium text-slate-700 mb-1">
                    ABN / Contractor Licence
                  </label>
                  <input
                    id="ob-abn"
                    type="text"
                    value={abnOrLicense}
                    onChange={(e) => setAbnOrLicense(e.target.value)}
                    placeholder="ABN 12 345 678 901"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ob-state" className="block text-xs font-medium text-slate-700 mb-1">
                    Primary State / Territory *
                  </label>
                  <select
                    id="ob-state"
                    value={jurisdiction}
                    onChange={(e) => setJurisdiction(e.target.value as AustralianJurisdiction)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white focus:border-orange-600 focus:outline-none"
                  >
                    {JURISDICTION_CODES.map((code) => (
                      <option key={code} value={code}>
                        {code} — {AUSTRALIAN_JURISDICTIONS[code].stateName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ob-phone" className="block text-xs font-medium text-slate-700 mb-1">
                    Business Phone
                  </label>
                  <input
                    id="ob-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="04XX XXX XXX"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ob-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Compliance / Safety Email
                  </label>
                  <input
                    id="ob-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="safety@yourcompany.com.au"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600">
                Statutory regulator mapped:{' '}
                <span className="font-semibold text-slate-900">
                  {profile.regulatorName} ({profile.regulatorHotline})
                </span>{' '}
                · {profile.primaryLegislation}
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md"
                >
                  Next: First Job Site
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          )}

          {/* Step 2: First Active Site */}
          {step === 2 && (
            <form onSubmit={handleCreateLaunchKit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="ob-site-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Job Site / Project Name *
                  </label>
                  <input
                    id="ob-site-name"
                    type="text"
                    required
                    value={siteName}
                    onChange={(e) => setSiteName(e.target.value)}
                    placeholder="e.g. Martin Place Tower — L12 Fitout"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ob-site-code" className="block text-xs font-medium text-slate-700 mb-1">
                    Project Code
                  </label>
                  <input
                    id="ob-site-code"
                    type="text"
                    value={projectCode}
                    onChange={(e) => setProjectCode(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ob-site-addr" className="block text-xs font-medium text-slate-700 mb-1">
                  Street Address *
                </label>
                <input
                  id="ob-site-addr"
                  type="text"
                  required
                  value={siteAddress}
                  onChange={(e) => setSiteAddress(e.target.value)}
                  placeholder="e.g. 50 Martin Place, Sydney NSW 2000"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="ob-assembly" className="block text-xs font-medium text-slate-700 mb-1">
                  Emergency Assembly Point
                </label>
                <input
                  id="ob-assembly"
                  type="text"
                  value={assemblyPoint}
                  onChange={(e) => setAssemblyPoint(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ob-supervisor" className="block text-xs font-medium text-slate-700 mb-1">
                    Site Supervisor / First Aid Lead
                  </label>
                  <input
                    id="ob-supervisor"
                    type="text"
                    value={siteSupervisor}
                    onChange={(e) => setSiteSupervisor(e.target.value)}
                    placeholder="e.g. Jordan Patel"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ob-pc" className="block text-xs font-medium text-slate-700 mb-1">
                    Principal Contractor
                  </label>
                  <input
                    id="ob-pc"
                    type="text"
                    value={principalContractor}
                    onChange={(e) => setPrincipalContractor(e.target.value)}
                    placeholder="Leave blank if self"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md"
                >
                  Generate Site Launch Kit
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </form>
          )}

          {/* Step 3: Launch Kit */}
          {step === 3 && createdSite && preparedBranding && (
            <div className="p-6 space-y-5">
              <div className="flex items-start gap-3 p-4 rounded-md bg-emerald-50 border border-emerald-200">
                <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-950 space-y-1">
                  <p className="font-semibold">
                    {preparedBranding.companyName} — {createdSite.name} ({createdSite.projectCode})
                  </p>
                  <p className="text-emerald-800">
                    Configured for {createdSite.jurisdiction} ·{' '}
                    {createdSite.emergencyPlan.regulatorHotline}. Ready to launch your clean
                    production workspace with zero sample clutter.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={exportingEmergencyPdf}
                  onClick={() => void handleDownloadStarterPdf()}
                  className="p-4 rounded-md border border-slate-200 hover:border-slate-300 hover:bg-slate-50 bg-white text-left space-y-1.5 transition-colors disabled:opacity-60"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <FileDown className="h-4 w-4 text-orange-700 shrink-0" />
                    <span>
                      {exportingEmergencyPdf ? 'Generating PDF...' : 'Download Emergency Plan PDF'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Printable site noticeboard sheet with assembly point and state regulator hotline.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={exportingQrPdf}
                  onClick={() => void handleDownloadQrPoster()}
                  className="p-4 rounded-md border border-slate-200 hover:border-slate-300 hover:bg-slate-50 bg-white text-left space-y-1.5 transition-colors disabled:opacity-60"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <QrCode className="h-4 w-4 text-orange-700 shrink-0" />
                    <span>
                      {exportingQrPdf ? 'Generating Poster...' : 'Download Gate QR Poster PDF'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Printable A4 gate sign-on poster linked directly to this site&apos;s mobile muster roll.
                  </p>
                </button>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Edit Site Details
                </button>
                <button
                  type="button"
                  onClick={handleFinish}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md"
                >
                  <Building2 className="h-4 w-4" />
                  Launch Clean Production Workspace
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center gap-2 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <span>
            You can update your logo, PDF design, or restore demo data anytime in Branding &amp; PDF
            Design.
          </span>
        </div>
      </div>
    </div>
  );
};
