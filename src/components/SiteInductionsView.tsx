import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Camera,
  CheckCircle2,
  CheckSquare,
  CreditCard,
  Download,
  FileCheck2,
  MapPin,
  PhoneCall,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  Square,
  Trash2,
  Upload,
  UserCheck,
  X,
  ZoomIn,
} from 'lucide-react';
import { DEFAULT_INDUCTION_BRIEFING_ITEMS } from '../data/seedData';
import {
  CompanyBranding,
  HazardItem,
  InductionBriefingCategory,
  InductionBriefingItem,
  Site,
  SiteInductionRecord,
  WorkerCredentialPhoto,
  WorkerCredentialType,
} from '../types/ohs';
import { downloadCsv, formatDateShort, formatDateTime, generateId } from '../utils/ohsHelpers';
import { evaluateExpiryDate } from '../utils/expiryHelpers';
import { computeSignatureBindingHash, PRIVACY_COLLECTION_NOTICE } from '../utils/whsCompliance';
import { DocumentHeaderBanner } from './DocumentHeaderBanner';
import { SignaturePad } from './SignaturePad';

interface SiteInductionsViewProps {
  site: Site;
  branding: CompanyBranding;
  inductions: SiteInductionRecord[];
  activeHazards: HazardItem[];
  onCreateInduction: (record: SiteInductionRecord, alsoSignOn: boolean) => void;
  onUpdateInduction: (updated: SiteInductionRecord) => void;
  onNotify: (message: string) => void;
}

const BRIEFING_CATEGORIES: InductionBriefingCategory[] = [
  'Site Hazards',
  'Emergency Procedures',
  'PPE & Permits',
  'WHS Obligations',
];

const CREDENTIAL_TYPES: WorkerCredentialType[] = [
  'White Card',
  'High-Risk Work Licence',
  'Working at Heights',
  'EWP / Forklift',
  'First Aid',
  'Trade Licence',
  'Other Accreditation',
];

function createFreshBriefings(): InductionBriefingItem[] {
  return DEFAULT_INDUCTION_BRIEFING_ITEMS.map((item) => ({
    ...item,
    acknowledged: false,
  }));
}

function createInductionNumber(existingCount: number): string {
  const year = new Date().getFullYear();
  const seq = String(existingCount + 410).padStart(4, '0');
  return `IND-${year}-${seq}`;
}

function getWorkerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'WK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Resizes and compresses uploaded worker portrait or accreditation card photos
 * so they remain crisp for visual verification while staying compact for browser & cloud storage.
 */
async function compressImageFile(file: File, maxDimension = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Invalid image file.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export const SiteInductionsView: React.FC<SiteInductionsViewProps> = ({
  site,
  branding,
  inductions,
  activeHazards,
  onCreateInduction,
  onUpdateInduction,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'new' | 'gallery' | 'register'>('gallery');
  const [searchQuery, setSearchQuery] = useState('');
  const [credentialFilter, setCredentialFilter] = useState<'All' | WorkerCredentialType>('All');
  const [expiryFilter, setExpiryFilter] = useState<'all' | 'expired' | 'expiring-soon'>('all');
  const [viewingRecord, setViewingRecord] = useState<SiteInductionRecord | null>(null);

  // Lightbox state for zooming into worker portrait or White Card / accreditation photos
  const [lightbox, setLightbox] = useState<{
    title: string;
    subtitle: string;
    imageUrl: string;
  } | null>(null);

  // Add Accreditation Modal state (for adding/updating White Card or tickets on an inducted worker)
  const [credentialModalWorkerId, setCredentialModalWorkerId] = useState<string | null>(null);
  const [modalCredType, setModalCredType] = useState<WorkerCredentialType>('White Card');
  const [modalCredNumber, setModalCredNumber] = useState('');
  const [modalCredExpiry, setModalCredExpiry] = useState('');
  const [modalCredImage, setModalCredImage] = useState<string | null>(null);

  // New Worker Induction Form State
  const [workerName, setWorkerName] = useState('');
  const [company, setCompany] = useState('');
  const [trade, setTrade] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [licenceOrWhiteCard, setLicenceOrWhiteCard] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [inductedBy, setInductedBy] = useState(site.siteSupervisor);
  const [workerPhotoDataUrl, setWorkerPhotoDataUrl] = useState<string | null>(null);
  const [whiteCardPhotoDataUrl, setWhiteCardPhotoDataUrl] = useState<string | null>(null);
  const [extraCredsDraft, setExtraCredsDraft] = useState<WorkerCredentialPhoto[]>([]);
  const [briefingItems, setBriefingItems] = useState<InductionBriefingItem[]>(createFreshBriefings);
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [privacyConsentAccepted, setPrivacyConsentAccepted] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [alsoSignOn, setAlsoSignOn] = useState(true);

  // Custom site-specific briefing item inputs
  const [newBriefingCategory, setNewBriefingCategory] =
    useState<InductionBriefingCategory>('Site Hazards');
  const [newBriefingTitle, setNewBriefingTitle] = useState('');
  const [newBriefingDetails, setNewBriefingDetails] = useState('');

  useEffect(() => {
    setInductedBy(site.siteSupervisor);
  }, [site.id, site.siteSupervisor]);

  const acknowledgedCount = briefingItems.filter((item) => item.acknowledged).length;
  const totalBriefings = briefingItems.length;
  const allBriefingsChecked = totalBriefings > 0 && acknowledgedCount === totalBriefings;
  const completionPct =
    totalBriefings > 0 ? Math.round((acknowledgedCount / totalBriefings) * 100) : 0;

  const canSubmit =
    workerName.trim().length > 0 &&
    company.trim().length > 0 &&
    allBriefingsChecked &&
    declarationAccepted &&
    privacyConsentAccepted &&
    Boolean(signatureDataUrl);

  const validInductionsCount = inductions.filter((r) => r.status === 'Valid').length;
  const openSiteHazardsCount = activeHazards.filter((h) => h.status !== 'Closed').length;
  const totalCredentialsCount = inductions.reduce(
    (sum, rec) => sum + (rec.credentials?.length ?? (rec.licenceOrWhiteCard ? 1 : 0)),
    0
  );
  const whiteCardsWithPhotoCount = inductions.filter((rec) =>
    (rec.credentials ?? []).some((c) => c.type === 'White Card' && Boolean(c.imageDataUrl))
  ).length;

  const expirySummary = useMemo(() => {
    let expiredCount = 0;
    let expiringSoonCount = 0;
    for (const rec of inductions) {
      const creds = rec.credentials ?? [];
      for (const c of creds) {
        const ev = evaluateExpiryDate(c.expiryDate);
        if (ev.status === 'expired') expiredCount += 1;
        else if (ev.status === 'expiring-soon') expiringSoonCount += 1;
      }
      const indEv = evaluateExpiryDate(rec.expiresAt);
      if (indEv.status === 'expired') expiredCount += 1;
      else if (indEv.status === 'expiring-soon') expiringSoonCount += 1;
    }
    return { expiredCount, expiringSoonCount };
  }, [inductions]);

  const filteredInductions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inductions.filter((rec) => {
      const creds = rec.credentials ?? [];
      if (credentialFilter !== 'All') {
        const matchesType = creds.some((c) => c.type === credentialFilter);
        if (!matchesType) return false;
      }
      if (expiryFilter !== 'all') {
        const allStatuses = [
          ...creds.map((c) => evaluateExpiryDate(c.expiryDate).status),
          evaluateExpiryDate(rec.expiresAt).status,
        ];
        if (!allStatuses.includes(expiryFilter)) return false;
      }
      if (!q) return true;
      return (
        rec.workerName.toLowerCase().includes(q) ||
        rec.company.toLowerCase().includes(q) ||
        rec.trade.toLowerCase().includes(q) ||
        rec.inductionNumber.toLowerCase().includes(q) ||
        rec.licenceOrWhiteCard.toLowerCase().includes(q) ||
        creds.some(
          (c) =>
            c.type.toLowerCase().includes(q) || c.cardNumber.toLowerCase().includes(q)
        )
      );
    });
  }, [inductions, searchQuery, credentialFilter, expiryFilter]);

  const toggleBriefing = (id: string) => {
    setBriefingItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, acknowledged: !item.acknowledged } : item
      )
    );
  };

  const handleAcknowledgeAll = () => {
    setBriefingItems((prev) => prev.map((item) => ({ ...item, acknowledged: true })));
  };

  const handleAddCustomBriefing = () => {
    if (!newBriefingTitle.trim()) return;
    const item: InductionBriefingItem = {
      id: generateId('brf'),
      category: newBriefingCategory,
      title: newBriefingTitle.trim(),
      details:
        newBriefingDetails.trim() ||
        'Site-specific safety control briefed by supervisor prior to work commencement.',
      acknowledged: false,
    };
    setBriefingItems((prev) => [...prev, item]);
    setNewBriefingTitle('');
    setNewBriefingDetails('');
    onNotify('Added custom site briefing requirement to checklist.');
  };

  const handleResetForm = () => {
    setWorkerName('');
    setCompany('');
    setTrade('');
    setPhone('');
    setEmail('');
    setLicenceOrWhiteCard('');
    setEmergencyContactName('');
    setEmergencyContactPhone('');
    setWorkerPhotoDataUrl(null);
    setWhiteCardPhotoDataUrl(null);
    setExtraCredsDraft([]);
    setBriefingItems(createFreshBriefings());
    setDeclarationAccepted(false);
    setPrivacyConsentAccepted(false);
    setSignatureDataUrl(null);
  };

  const handleImagePick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    onResult: (dataUrl: string) => void
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 900);
      onResult(compressed);
    } catch {
      onNotify('Could not process that photo. Please upload a valid JPG, PNG, or WebP image.');
    }
  };

  const handleUpdateWorkerPortrait = async (
    rec: SiteInductionRecord,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 640);
      onUpdateInduction({ ...rec, workerPhotoDataUrl: compressed });
      onNotify(`Updated worker portrait for ${rec.workerName}.`);
    } catch {
      onNotify('Could not upload worker portrait.');
    }
  };

  const handleQuickUploadWhiteCardPhoto = async (
    rec: SiteInductionRecord,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 960);
      const existingCreds = rec.credentials ?? [];
      const hasWhiteCard = existingCreds.some((c) => c.type === 'White Card');
      const nextCreds: WorkerCredentialPhoto[] = hasWhiteCard
        ? existingCreds.map((c) =>
            c.type === 'White Card'
              ? { ...c, imageDataUrl: compressed, uploadedAt: new Date().toISOString() }
              : c
          )
        : [
            {
              id: generateId('cred'),
              type: 'White Card',
              cardNumber: rec.licenceOrWhiteCard || 'Verified on site',
              expiryDate: 'No Expiry',
              imageDataUrl: compressed,
              uploadedAt: new Date().toISOString(),
            },
            ...existingCreds,
          ];
      onUpdateInduction({ ...rec, credentials: nextCreds });
      onNotify(`Saved White Card photo for ${rec.workerName}.`);
    } catch {
      onNotify('Could not upload White Card photo.');
    }
  };

  const openAddCredentialModal = (workerId: string, defaultType: WorkerCredentialType = 'White Card') => {
    const worker = inductions.find((i) => i.id === workerId);
    setCredentialModalWorkerId(workerId);
    setModalCredType(defaultType);
    setModalCredNumber(defaultType === 'White Card' ? worker?.licenceOrWhiteCard ?? '' : '');
    setModalCredExpiry(defaultType === 'White Card' ? 'No Expiry' : '');
    setModalCredImage(null);
  };

  const handleSaveModalCredential = (e: React.FormEvent) => {
    e.preventDefault();
    if (!credentialModalWorkerId) return;
    const target = inductions.find((i) => i.id === credentialModalWorkerId);
    if (!target) return;

    const newCred: WorkerCredentialPhoto = {
      id: generateId('cred'),
      type: modalCredType,
      cardNumber: modalCredNumber.trim() || 'Verified on site',
      expiryDate: modalCredExpiry.trim() || (modalCredType === 'White Card' ? 'No Expiry' : 'TBC'),
      imageDataUrl: modalCredImage,
      uploadedAt: new Date().toISOString(),
    };

    const existingCreds = target.credentials ?? [];
    const nextCreds =
      modalCredType === 'White Card'
        ? [newCred, ...existingCreds.filter((c) => c.type !== 'White Card')]
        : [...existingCreds, newCred];

    onUpdateInduction({
      ...target,
      licenceOrWhiteCard:
        modalCredType === 'White Card' && modalCredNumber.trim()
          ? modalCredNumber.trim()
          : target.licenceOrWhiteCard,
      credentials: nextCreds,
    });
    setCredentialModalWorkerId(null);
    setModalCredImage(null);
    onNotify(`Saved ${modalCredType} accreditation for ${target.workerName}.`);
  };

  const handleDeleteCredential = (rec: SiteInductionRecord, credId: string) => {
    const nextCreds = (rec.credentials ?? []).filter((c) => c.id !== credId);
    onUpdateInduction({ ...rec, credentials: nextCreds });
    onNotify(`Removed accreditation from ${rec.workerName}.`);
  };

  const handleSubmitInduction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      onNotify(
        'Complete worker details, acknowledge all safety briefings, accept the WHS declaration & Privacy Notice, and sign to finish induction.'
      );
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const expiry = new Date(now);
    expiry.setFullYear(expiry.getFullYear() + 1);
    const inductionNumber = createInductionNumber(inductions.length);
    const signatureBindingHash = await computeSignatureBindingHash({
      documentId: inductionNumber,
      version: '1.0',
      signerName: workerName.trim(),
      signedAt: nowIso,
      summary: `${site.projectCode}|${briefingItems.length}briefings|APP5Consent`,
    });

    const credentials: WorkerCredentialPhoto[] = [
      {
        id: generateId('cred'),
        type: 'White Card',
        cardNumber: licenceOrWhiteCard.trim() || 'Verified on site',
        expiryDate: 'No Expiry',
        imageDataUrl: whiteCardPhotoDataUrl,
        uploadedAt: nowIso,
      },
      ...extraCredsDraft,
    ];

    const record: SiteInductionRecord = {
      id: generateId('ind'),
      siteId: site.id,
      inductionNumber,
      workerName: workerName.trim(),
      company: company.trim(),
      trade: trade.trim() || 'General Trade / Staff',
      phone: phone.trim() || '—',
      email: email.trim() || '—',
      emergencyContactName: emergencyContactName.trim() || 'Not provided',
      emergencyContactPhone: emergencyContactPhone.trim() || '—',
      licenceOrWhiteCard: licenceOrWhiteCard.trim() || 'Verified on site',
      inductedBy: inductedBy.trim() || site.siteSupervisor,
      briefingItems: briefingItems.map((b) => ({ ...b })),
      declarationAccepted: true,
      privacyConsentAccepted: true,
      privacyConsentAt: nowIso,
      signatureDataUrl,
      signatureBindingHash,
      workerPhotoDataUrl,
      credentials,
      completedAt: nowIso,
      expiresAt: expiry.toISOString().slice(0, 10),
      status: 'Valid',
    };

    onCreateInduction(record, alsoSignOn);
    setViewingRecord(record);
    handleResetForm();
    setActiveTab('gallery');
    onNotify(
      alsoSignOn
        ? `Induction ${record.inductionNumber} completed (ETA hash ${signatureBindingHash.slice(0, 10)}) and signed onto site register.`
        : `Induction ${record.inductionNumber} completed for ${record.workerName}.`
    );
  };

  const handleExportCsv = () => {
    const headers = [
      'Induction Number',
      'Site',
      'Worker Name',
      'Company',
      'Trade / Role',
      'White Card / Licence',
      'Accreditations On File',
      'Phone',
      'Emergency Contact',
      'Briefings Acknowledged',
      'Signed Digitally',
      'Inducted By',
      'Completed At',
      'Expires At',
      'Status',
    ];
    const rows = inductions.map((rec) => [
      rec.inductionNumber,
      site.name,
      rec.workerName,
      rec.company,
      rec.trade,
      rec.licenceOrWhiteCard,
      (rec.credentials ?? []).map((c) => `${c.type}: ${c.cardNumber}`).join(' | '),
      rec.phone,
      `${rec.emergencyContactName} (${rec.emergencyContactPhone})`,
      `${rec.briefingItems.filter((b) => b.acknowledged).length}/${rec.briefingItems.length}`,
      rec.signatureDataUrl ? 'Yes' : 'No',
      rec.inductedBy,
      formatDateTime(rec.completedAt),
      rec.expiresAt,
      rec.status,
    ]);
    downloadCsv(`site-inductions-${site.projectCode}.csv`, headers, rows);
    onNotify(`Exported ${inductions.length} site induction records to CSV.`);
  };

  const modalWorker = credentialModalWorkerId
    ? inductions.find((i) => i.id === credentialModalWorkerId) ?? null
    : null;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Digital Site Inductions &amp; Worker Accreditations
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Verify mandatory safety briefings with digital signatures and maintain a visual photo
            gallery of workers, White Cards, and high-risk accreditations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center p-1 bg-slate-100 border border-slate-200 rounded-md">
            <button
              type="button"
              onClick={() => setActiveTab('gallery')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                activeTab === 'gallery'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Worker &amp; Card Gallery ({inductions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('new')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                activeTab === 'new'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              New Worker Induction
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                activeTab === 'register'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Inducted Register
            </button>
          </div>
          {inductions.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Valid Inducted Workers</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {validInductionsCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">Current for {site.projectCode}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Accreditations &amp; Licences</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {totalCredentialsCount}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {whiteCardsWithPhotoCount} White Card photo{whiteCardsWithPhotoCount === 1 ? '' : 's'} uploaded
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Mandatory Safety Briefings</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {totalBriefings}
          </div>
          <div className="mt-1 text-xs text-slate-500">100% acknowledgement required</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Active Site Hazards Briefed</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-orange-700">
            {openSiteHazardsCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            Muster: {site.emergencyPlan.assemblyPoint}
          </div>
        </div>
      </div>

      {/* TAB 1: WORKERS & ACCREDITATIONS PHOTO GALLERY (INCLUDING WHITE CARD) */}
      {activeTab === 'gallery' && (
        <div className="space-y-4">
          {/* Automated White Card & Licence Expiry Alert Summary */}
          {(expirySummary.expiredCount > 0 || expirySummary.expiringSoonCount > 0) && (
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <AlertTriangle className="h-4 w-4 text-orange-700 shrink-0" />
                  Automated Licence Expiry Monitor:
                </span>
                {expirySummary.expiredCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpiryFilter((prev) => (prev === 'expired' ? 'all' : 'expired'))
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold transition-colors ${
                      expiryFilter === 'expired'
                        ? 'bg-red-700 text-white border-red-700'
                        : 'bg-red-50 text-red-700 border-red-300 hover:bg-red-100'
                    }`}
                  >
                    <span className="font-mono tabular-nums">{expirySummary.expiredCount}</span>
                    Expired (Red)
                  </button>
                )}
                {expirySummary.expiringSoonCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpiryFilter((prev) =>
                        prev === 'expiring-soon' ? 'all' : 'expiring-soon'
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-semibold transition-colors ${
                      expiryFilter === 'expiring-soon'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                    }`}
                  >
                    <span className="font-mono tabular-nums">{expirySummary.expiringSoonCount}</span>
                    Expiring Within 30 Days (Yellow)
                  </button>
                )}
              </div>
              {expiryFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setExpiryFilter('all')}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                >
                  Show All Workers
                </button>
              )}
            </div>
          )}

          {/* Search & Accreditation Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search worker, White Card #, licence, or company..."
                  className="w-full rounded-md border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-orange-600 focus:outline-none"
                />
              </div>
              <select
                aria-label="Filter by accreditation type"
                value={credentialFilter}
                onChange={(e) =>
                  setCredentialFilter(e.target.value as 'All' | WorkerCredentialType)
                }
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-orange-600 focus:outline-none"
              >
                <option value="All">All Accreditations</option>
                {CREDENTIAL_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by expiry status"
                value={expiryFilter}
                onChange={(e) =>
                  setExpiryFilter(e.target.value as 'all' | 'expired' | 'expiring-soon')
                }
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-orange-600 focus:outline-none"
              >
                <option value="all">All Expiry Statuses</option>
                <option value="expired">Expired Only (Red)</option>
                <option value="expiring-soon">Expiring Within 30 Days (Yellow)</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('new')}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Induct New Worker
            </button>
          </div>

          {filteredInductions.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-2">
              <Award className="h-9 w-9 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">
                No workers match this gallery filter
              </p>
              <p className="text-xs text-slate-500">
                Induct a worker or clear your search filter to view worker portraits, White Cards,
                and accreditations.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredInductions.map((rec) => {
                const creds = rec.credentials ?? [];
                const whiteCard = creds.find((c) => c.type === 'White Card');
                const otherCreds = creds.filter((c) => c.type !== 'White Card');
                const whiteCardEval = evaluateExpiryDate(whiteCard?.expiryDate);
                const inductionEval = evaluateExpiryDate(rec.expiresAt);
                const hasExpired =
                  whiteCardEval.status === 'expired' ||
                  inductionEval.status === 'expired' ||
                  otherCreds.some((c) => evaluateExpiryDate(c.expiryDate).status === 'expired');
                const hasExpiringSoon =
                  !hasExpired &&
                  (whiteCardEval.status === 'expiring-soon' ||
                    inductionEval.status === 'expiring-soon' ||
                    otherCreds.some(
                      (c) => evaluateExpiryDate(c.expiryDate).status === 'expiring-soon'
                    ));

                return (
                  <article
                    key={rec.id}
                    className={`bg-white rounded-lg overflow-hidden flex flex-col border ${
                      hasExpired
                        ? 'border-red-300'
                        : hasExpiringSoon
                          ? 'border-amber-300'
                          : 'border-slate-200'
                    }`}
                  >
                    {/* Worker Identity & Portrait Header */}
                    <div className="p-4 border-b border-slate-200 flex items-start gap-3.5">
                      <div className="relative shrink-0">
                        {rec.workerPhotoDataUrl ? (
                          <button
                            type="button"
                            onClick={() =>
                              setLightbox({
                                title: rec.workerName,
                                subtitle: `${rec.trade} · ${rec.company} · ${rec.inductionNumber}`,
                                imageUrl: rec.workerPhotoDataUrl!,
                              })
                            }
                            className="group relative h-16 w-16 rounded-lg overflow-hidden border border-slate-200 block focus:outline-none focus:ring-2 focus:ring-orange-600"
                            title="View full-size worker portrait"
                          >
                            <img
                              src={rec.workerPhotoDataUrl}
                              alt={`${rec.workerName} portrait`}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 flex items-center justify-center transition-colors">
                              <ZoomIn className="h-4 w-4 text-white opacity-0 group-hover:opacity-100" />
                            </span>
                          </button>
                        ) : (
                          <div className="h-16 w-16 rounded-lg bg-slate-900 text-white flex items-center justify-center font-display font-bold text-lg tracking-tight border border-slate-800">
                            {getWorkerInitials(rec.workerName)}
                          </div>
                        )}
                        <label
                          className="absolute -bottom-1.5 -right-1.5 h-6 w-6 rounded-full bg-white border border-slate-300 shadow-xs flex items-center justify-center text-slate-600 hover:text-orange-700 hover:border-orange-400 cursor-pointer"
                          title="Upload or change worker portrait photo"
                        >
                          <Camera className="h-3 w-3" />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => void handleUpdateWorkerPortrait(rec, e)}
                          />
                        </label>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900 truncate">
                            {rec.workerName}
                          </h3>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                              hasExpired
                                ? 'text-red-700'
                                : hasExpiringSoon
                                  ? 'text-amber-700'
                                  : rec.status === 'Valid'
                                    ? 'text-emerald-700'
                                    : 'text-red-700'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                hasExpired
                                  ? 'bg-red-600'
                                  : hasExpiringSoon
                                    ? 'bg-amber-500'
                                    : rec.status === 'Valid'
                                      ? 'bg-emerald-600'
                                      : 'bg-red-600'
                              }`}
                            />
                            {hasExpired
                              ? 'Action Required'
                              : hasExpiringSoon
                                ? 'Renew <=30d'
                                : rec.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 truncate">{rec.trade}</p>
                        <p className="text-xs text-slate-500 truncate">{rec.company}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-slate-500">
                          <span>{rec.inductionNumber}</span>
                          <span>&middot;</span>
                          <span
                            className={
                              inductionEval.status === 'expired'
                                ? 'text-red-700 font-semibold'
                                : inductionEval.status === 'expiring-soon'
                                  ? 'text-amber-800 font-semibold'
                                  : ''
                            }
                          >
                            Exp {rec.expiresAt}
                            {inductionEval.status === 'expired' ||
                            inductionEval.status === 'expiring-soon'
                              ? ` (${inductionEval.label})`
                              : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* White Card Dedicated Verification Slot */}
                    <div
                      className={`p-4 border-b space-y-2.5 ${
                        whiteCardEval.status === 'expired'
                          ? 'bg-red-50/90 border-red-200'
                          : whiteCardEval.status === 'expiring-soon'
                            ? 'bg-amber-50/90 border-amber-200'
                            : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                          <CreditCard
                            className={`h-3.5 w-3.5 ${
                              whiteCardEval.status === 'expired'
                                ? 'text-red-700'
                                : whiteCardEval.status === 'expiring-soon'
                                  ? 'text-amber-700'
                                  : 'text-orange-700'
                            }`}
                          />
                          <span>White Card (General Construction)</span>
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-slate-700">
                          {whiteCard?.cardNumber || rec.licenceOrWhiteCard || 'Pending'}
                        </span>
                      </div>
                      {(whiteCardEval.status === 'expired' ||
                        whiteCardEval.status === 'expiring-soon') && (
                        <div
                          className={`flex items-center justify-between gap-2 text-[11px] font-semibold px-2.5 py-1.5 rounded border ${
                            whiteCardEval.status === 'expired'
                              ? 'bg-red-100/80 border-red-300 text-red-800'
                              : 'bg-amber-100/80 border-amber-300 text-amber-900'
                          }`}
                        >
                          <span>{whiteCardEval.label}</span>
                          <span className="font-mono tabular-nums">
                            Exp: {whiteCard?.expiryDate}
                          </span>
                        </div>
                      )}

                      {whiteCard?.imageDataUrl ? (
                        <div className="relative group rounded-md overflow-hidden border border-slate-200 bg-white">
                          <button
                            type="button"
                            onClick={() =>
                              setLightbox({
                                title: `${rec.workerName} — White Card`,
                                subtitle: `Card # ${whiteCard.cardNumber} · Uploaded ${formatDateShort(whiteCard.uploadedAt)}`,
                                imageUrl: whiteCard.imageDataUrl!,
                              })
                            }
                            className="w-full block focus:outline-none"
                          >
                            <img
                              src={whiteCard.imageDataUrl}
                              alt={`White Card for ${rec.workerName}`}
                              className="w-full h-36 object-cover"
                            />
                            <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/30 flex items-center justify-center transition-colors">
                              <span className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-900/85 text-white text-[11px] font-medium">
                                <ZoomIn className="h-3.5 w-3.5" />
                                Inspect Card
                              </span>
                            </span>
                          </button>
                          <label className="absolute top-2 right-2 px-2 py-1 rounded bg-white/95 border border-slate-300 text-[11px] font-medium text-slate-700 hover:text-slate-900 cursor-pointer shadow-xs">
                            Replace
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => void handleQuickUploadWhiteCardPhoto(rec, e)}
                            />
                          </label>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center gap-1.5 h-28 rounded-md border border-dashed border-slate-300 bg-white hover:border-orange-500 hover:bg-orange-50/30 transition-colors cursor-pointer px-3 text-center">
                          <Upload className="h-4 w-4 text-slate-400" />
                          <span className="text-xs font-medium text-slate-700">
                            Upload White Card Photo
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Card #{whiteCard?.cardNumber || rec.licenceOrWhiteCard} &middot; Front photo
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => void handleQuickUploadWhiteCardPhoto(rec, e)}
                          />
                        </label>
                      )}
                    </div>

                    {/* Additional Accreditations & High-Risk Licences */}
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            Accreditations &amp; Licences ({otherCreds.length})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              openAddCredentialModal(rec.id, 'High-Risk Work Licence')
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap"
                          >
                            <Plus className="h-3 w-3" />
                            Add Card
                          </button>
                        </div>

                        {otherCreds.length === 0 ? (
                          <p className="text-xs text-slate-500 py-1">
                            No additional licences attached yet.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {otherCreds.map((cred) => {
                              const credEval = evaluateExpiryDate(cred.expiryDate);
                              const rowClass =
                                credEval.status === 'expired'
                                  ? 'border-red-300 bg-red-50'
                                  : credEval.status === 'expiring-soon'
                                    ? 'border-amber-300 bg-amber-50'
                                    : 'border-slate-200 bg-slate-50/50';
                              return (
                                <div
                                  key={cred.id}
                                  className={`flex items-center gap-2.5 p-2 rounded-md border ${rowClass}`}
                                >
                                  {cred.imageDataUrl ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setLightbox({
                                          title: `${rec.workerName} — ${cred.type}`,
                                          subtitle: `Licence # ${cred.cardNumber} · Expires ${cred.expiryDate}`,
                                          imageUrl: cred.imageDataUrl!,
                                        })
                                      }
                                      className="h-11 w-16 rounded overflow-hidden border border-slate-200 shrink-0 bg-white hover:ring-2 hover:ring-orange-600"
                                      title="Inspect accreditation photo"
                                    >
                                      <img
                                        src={cred.imageDataUrl}
                                        alt={`${cred.type} for ${rec.workerName}`}
                                        className="h-full w-full object-cover"
                                      />
                                    </button>
                                  ) : (
                                    <div className="h-11 w-16 rounded border border-slate-200 bg-white flex items-center justify-center text-slate-400 shrink-0">
                                      <Award className="h-4 w-4" />
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1 text-xs">
                                    <div className="font-medium text-slate-900 truncate">
                                      {cred.type}
                                    </div>
                                    <div className="font-mono text-[11px] text-slate-600 truncate">
                                      {cred.cardNumber}
                                    </div>
                                    <div
                                      className={`text-[11px] font-medium ${
                                        credEval.status === 'expired'
                                          ? 'text-red-700 font-semibold'
                                          : credEval.status === 'expiring-soon'
                                            ? 'text-amber-800 font-semibold'
                                            : 'text-slate-500'
                                      }`}
                                    >
                                      Exp: {cred.expiryDate}
                                      {(credEval.status === 'expired' ||
                                        credEval.status === 'expiring-soon') && (
                                        <span className="ml-1.5">· {credEval.label}</span>
                                      )}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCredential(rec, cred.id)}
                                    className="p-1 text-slate-400 hover:text-red-700 rounded shrink-0"
                                    title="Remove accreditation"
                                    aria-label={`Remove ${cred.type}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500 font-mono">
                          {rec.briefingItems.filter((b) => b.acknowledged).length}/
                          {rec.briefingItems.length} Briefings
                        </span>
                        <button
                          type="button"
                          onClick={() => setViewingRecord(rec)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded"
                        >
                          View Certificate
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: NEW DIGITAL SITE INDUCTION FORM */}
      {activeTab === 'new' && (
        <form
          onSubmit={(e) => void handleSubmitInduction(e)}
          className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"
        >
          <div className="xl:col-span-8 space-y-6">
            {/* Step 1: Worker Information + Portrait & White Card Upload */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    1. Worker Details, Photo &amp; White Card
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Enter personnel details and attach portrait and White Card photos for the site gallery
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-500">
                  Next Card: {createInductionNumber(inductions.length)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Worker Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={workerName}
                    onChange={(e) => setWorkerName(e.target.value)}
                    placeholder="e.g. Jordan Patel"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Company / Employer *
                  </label>
                  <input
                    type="text"
                    required
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="e.g. Metro Electrical Services"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Trade / Role
                  </label>
                  <input
                    type="text"
                    value={trade}
                    onChange={(e) => setTrade(e.target.value)}
                    placeholder="e.g. Electrician, Warehouse Ops"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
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
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="worker@company.com"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    White Card Number
                  </label>
                  <input
                    type="text"
                    value={licenceOrWhiteCard}
                    onChange={(e) => setLicenceOrWhiteCard(e.target.value)}
                    placeholder="e.g. CGI-992841"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Emergency Contact Name
                  </label>
                  <input
                    type="text"
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                    placeholder="Next of kin / emergency contact"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Emergency Contact Phone
                  </label>
                  <input
                    type="tel"
                    value={emergencyContactPhone}
                    onChange={(e) => setEmergencyContactPhone(e.target.value)}
                    placeholder="04XX XXX XXX"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Inducted By (Supervisor)
                  </label>
                  <input
                    type="text"
                    value={inductedBy}
                    onChange={(e) => setInductedBy(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Photo Uploads for Worker Portrait & White Card */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
                <div className="p-3 rounded-md border border-slate-200 bg-slate-50 flex items-center gap-3">
                  {workerPhotoDataUrl ? (
                    <img
                      src={workerPhotoDataUrl}
                      alt="Worker portrait preview"
                      className="h-14 w-14 rounded-md object-cover border border-slate-300 shrink-0"
                    />
                  ) : (
                    <div className="h-14 w-14 rounded-md bg-white border border-dashed border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                      <Camera className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900">Worker Portrait Photo</div>
                    <p className="text-[11px] text-slate-500">Shown in the site personnel gallery</p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded cursor-pointer">
                        <Upload className="h-3 w-3" />
                        {workerPhotoDataUrl ? 'Change' : 'Upload Photo'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleImagePick(e, setWorkerPhotoDataUrl)}
                        />
                      </label>
                      {workerPhotoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setWorkerPhotoDataUrl(null)}
                          className="text-[11px] text-slate-500 hover:text-red-700"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-md border border-slate-200 bg-slate-50 flex items-center gap-3">
                  {whiteCardPhotoDataUrl ? (
                    <img
                      src={whiteCardPhotoDataUrl}
                      alt="White Card preview"
                      className="h-14 w-20 rounded-md object-cover border border-slate-300 shrink-0"
                    />
                  ) : (
                    <div className="h-14 w-20 rounded-md bg-white border border-dashed border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                      <CreditCard className="h-5 w-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900">White Card Photo</div>
                    <p className="text-[11px] text-slate-500">Front photo of Construction White Card</p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded cursor-pointer">
                        <Upload className="h-3 w-3" />
                        {whiteCardPhotoDataUrl ? 'Change' : 'Upload Card'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleImagePick(e, setWhiteCardPhotoDataUrl)}
                        />
                      </label>
                      {whiteCardPhotoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setWhiteCardPhotoDataUrl(null)}
                          className="text-[11px] text-slate-500 hover:text-red-700"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Step 2: Mandatory Safety Briefings Checklist */}
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    2. Required Safety Briefings Checklist
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Confirm each site hazard, emergency procedure, and WHS requirement has been briefed
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-700">
                    {acknowledgedCount}/{totalBriefings} ({completionPct}%)
                  </span>
                  {!allBriefingsChecked && (
                    <button
                      type="button"
                      onClick={handleAcknowledgeAll}
                      className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                    >
                      Acknowledge All
                    </button>
                  )}
                </div>
              </div>

              <div className="h-1.5 bg-slate-100 w-full">
                <div
                  className={`h-full transition-all duration-200 ${
                    allBriefingsChecked ? 'bg-emerald-600' : 'bg-orange-600'
                  }`}
                  style={{ width: `${completionPct}%` }}
                />
              </div>

              <div className="divide-y divide-slate-200">
                {briefingItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleBriefing(item.id)}
                    className={`w-full text-left px-5 py-3.5 flex items-start gap-3.5 transition-colors ${
                      item.acknowledged ? 'bg-emerald-50/40' : 'hover:bg-slate-50'
                    }`}
                  >
                    <span className="mt-0.5 shrink-0">
                      {item.acknowledged ? (
                        <CheckSquare className="h-5 w-5 text-emerald-700" />
                      ) : (
                        <Square className="h-5 w-5 text-slate-400" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900">
                          {idx + 1}. {item.title}
                        </span>
                        <span className="text-xs font-mono text-slate-500">{item.category}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">{item.details}</p>
                    </div>
                  </button>
                ))}
              </div>

              {/* Add Site-Specific Custom Briefing Item */}
              <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 space-y-2.5">
                <div className="text-xs font-semibold text-slate-700">
                  Add Site-Specific Briefing Requirement (Optional)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <select
                    value={newBriefingCategory}
                    onChange={(e) =>
                      setNewBriefingCategory(e.target.value as InductionBriefingCategory)
                    }
                    className="sm:col-span-3 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-orange-600 focus:outline-none"
                  >
                    {BRIEFING_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newBriefingTitle}
                    onChange={(e) => setNewBriefingTitle(e.target.value)}
                    placeholder="Briefing topic (e.g. Crane Lift Exclusion Zone)"
                    className="sm:col-span-4 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-orange-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newBriefingDetails}
                    onChange={(e) => setNewBriefingDetails(e.target.value)}
                    placeholder="Key safety requirement or control..."
                    className="sm:col-span-3 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-orange-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomBriefing}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Item
                  </button>
                </div>
              </div>
            </section>

            {/* Step 3: Declaration & Worker Digital Signature */}
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-base font-semibold text-slate-900">
                  3. Worker Verification &amp; Digital Signature
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Worker must verify comprehension of site hazards and emergency procedures before signing
                </p>
              </div>

              <label className="flex items-start gap-3 p-3.5 rounded-md border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={declarationAccepted}
                  onChange={(e) => setDeclarationAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-orange-700 focus:ring-orange-600"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  I verify that I have completed the site safety induction for{' '}
                  <strong className="text-slate-900">{site.name}</strong>, understand all identified
                  site hazards, PPE rules, SWMS obligations, and emergency evacuation procedures
                  (Assembly Point:{' '}
                  <strong className="text-slate-900">{site.emergencyPlan.assemblyPoint}</strong>),
                  and agree to comply with all site WHS directions and report any hazard or incident
                  immediately.
                </span>
              </label>

              <label className="flex items-start gap-3 p-3.5 rounded-md border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacyConsentAccepted}
                  onChange={(e) => setPrivacyConsentAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-orange-700 focus:ring-orange-600"
                />
                <span className="text-[11px] text-slate-600 leading-relaxed">
                  {PRIVACY_COLLECTION_NOTICE}
                </span>
              </label>

              <SignaturePad
                value={signatureDataUrl}
                onChange={setSignatureDataUrl}
                label="Worker Digital Signature * (bound via SHA-256 hash & UTC timestamp — Electronic Transactions Act 1999)"
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoSignOn}
                    onChange={(e) => setAlsoSignOn(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-orange-700 focus:ring-orange-600"
                  />
                  Also sign worker onto today&apos;s live Site Attendance Register
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleResetForm}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                  >
                    Reset
                  </button>
                  <button
                    type="submit"
                    disabled={!canSubmit}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-md whitespace-nowrap"
                  >
                    <BadgeCheck className="h-4 w-4" />
                    Complete Induction &amp; Verify
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Right 4 Columns: Active Site Hazard & Emergency Reference Card */}
          <aside className="xl:col-span-4 space-y-4">
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-center gap-2 text-slate-900">
                <ShieldAlert className="h-4 w-4 text-orange-700" />
                <h3 className="text-sm font-semibold">Site Emergency Briefing Summary</h3>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-md bg-slate-50 border border-slate-200">
                  <div className="text-slate-500 font-medium">Site Location</div>
                  <div className="mt-0.5 font-semibold text-slate-900 flex items-start gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-500 mt-0.5 shrink-0" />
                    <span>{site.emergencyPlan.siteAddress || site.address}</span>
                  </div>
                </div>

                <div className="p-3 rounded-md bg-orange-50/70 border border-orange-200">
                  <div className="text-orange-800 font-medium">Emergency Assembly Point</div>
                  <div className="mt-0.5 font-semibold text-slate-900">
                    {site.emergencyPlan.assemblyPoint}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 pt-1">
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">First Aid Officer</span>
                    <span className="font-medium text-slate-900">
                      {site.emergencyPlan.firstAidOfficer}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Fire Warden</span>
                    <span className="font-medium text-slate-900">
                      {site.emergencyPlan.fireWarden}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                    <span className="text-slate-500">Emergency Services</span>
                    <span className="font-mono font-semibold text-red-700">
                      {site.emergencyPlan.emergencyNumber}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span className="text-slate-500">Nearest Hospital</span>
                    <span className="font-medium text-slate-900 text-right">
                      {site.emergencyPlan.nearestHospital}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200">
                  <div className="text-slate-500 font-medium mb-1">Evacuation Protocol</div>
                  <p className="text-slate-700 leading-relaxed">
                    {site.emergencyPlan.evacuationNotes}
                  </p>
                </div>

                {site.emergencyPlan.firstAidPhone && site.emergencyPlan.firstAidPhone !== 'TBC' && (
                  <a
                    href={`tel:${site.emergencyPlan.firstAidPhone.replace(/[^+\d]/g, '')}`}
                    className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                  >
                    <PhoneCall className="h-3.5 w-3.5 text-emerald-700" />
                    Quick-Dial First Aid ({site.emergencyPlan.firstAidPhone})
                  </a>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Live Site Hazards to Brief
                  </h3>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {openSiteHazardsCount} open
                </span>
              </div>
              {openSiteHazardsCount === 0 ? (
                <p className="text-xs text-slate-500">
                  No open hazards currently logged for this site. Review standard site controls above.
                </p>
              ) : (
                <ul className="space-y-2">
                  {activeHazards
                    .filter((h) => h.status !== 'Closed')
                    .slice(0, 4)
                    .map((haz) => (
                      <li
                        key={haz.id}
                        className="p-2.5 rounded-md bg-slate-50 border border-slate-200 text-xs"
                      >
                        <div className="font-medium text-slate-900">{haz.title}</div>
                        <div className="mt-0.5 text-slate-500">
                          {haz.location} &middot; Control: {haz.controlType}
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </aside>
        </form>
      )}

      {/* TAB 3: INDUCTED PERSONNEL REGISTER */}
      {activeTab === 'register' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-900">
                Completed Digital Site Inductions
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search worker, company, or IND #..."
                  className="w-60 rounded-md border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-orange-600 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('new')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Induct Worker
              </button>
            </div>
          </div>

          {filteredInductions.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <FileCheck2 className="h-8 w-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">No digital inductions found</p>
              <p className="text-xs text-slate-500">
                Complete a new worker induction to record verified safety briefings and digital
                signatures.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Induction #</th>
                    <th className="py-3 px-4">Worker &amp; Company</th>
                    <th className="py-3 px-4">White Card &amp; Cards</th>
                    <th className="py-3 px-4">Safety Briefings</th>
                    <th className="py-3 px-4">Signature &amp; Date</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Certificate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredInductions.map((rec) => {
                    const checked = rec.briefingItems.filter((b) => b.acknowledged).length;
                    const creds = rec.credentials ?? [];
                    const expiredCreds = creds.filter(
                      (c) => evaluateExpiryDate(c.expiryDate).status === 'expired'
                    ).length;
                    const soonCreds = creds.filter(
                      (c) => evaluateExpiryDate(c.expiryDate).status === 'expiring-soon'
                    ).length;
                    return (
                      <tr
                        key={rec.id}
                        className={`transition-colors ${
                          expiredCreds > 0
                            ? 'bg-red-50/40 hover:bg-red-50/70'
                            : soonCreds > 0
                              ? 'bg-amber-50/40 hover:bg-amber-50/70'
                              : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {rec.inductionNumber}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{rec.workerName}</div>
                          <div className="text-slate-500">{rec.company}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-slate-800">{rec.licenceOrWhiteCard}</div>
                          <div className="text-[11px] text-slate-500">
                            {creds.length} accreditation(s)
                            {expiredCreds > 0 && (
                              <span className="ml-1.5 font-semibold text-red-700">
                                · {expiredCreds} expired
                              </span>
                            )}
                            {soonCreds > 0 && (
                              <span className="ml-1.5 font-semibold text-amber-800">
                                · {soonCreds} renewing &le;30d
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-emerald-700 font-medium whitespace-nowrap">
                          {checked}/{rec.briefingItems.length} Verified
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-800 whitespace-nowrap">
                            {formatDateShort(rec.completedAt)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {rec.signatureDataUrl ? 'Signed digitally' : 'Verified on file'}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 font-medium ${
                              expiredCreds > 0
                                ? 'text-red-700'
                                : soonCreds > 0
                                  ? 'text-amber-800'
                                  : rec.status === 'Valid'
                                    ? 'text-emerald-700'
                                    : 'text-red-700'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                expiredCreds > 0
                                  ? 'bg-red-600'
                                  : soonCreds > 0
                                    ? 'bg-amber-500'
                                    : rec.status === 'Valid'
                                      ? 'bg-emerald-600'
                                      : 'bg-red-600'
                              }`}
                            />
                            {expiredCreds > 0
                              ? 'Card Expired'
                              : soonCreds > 0
                                ? 'Renew <=30d'
                                : rec.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setViewingRecord(rec)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded"
                          >
                            View Record
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ADD WHITE CARD / ACCREDITATION MODAL */}
      {modalWorker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px] no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Add Accreditation / Card Photo
                </h2>
                <p className="text-xs text-slate-500">{modalWorker.workerName}</p>
              </div>
              <button
                type="button"
                onClick={() => setCredentialModalWorkerId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveModalCredential} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Accreditation / Licence Type
                </label>
                <select
                  value={modalCredType}
                  onChange={(e) => setModalCredType(e.target.value as WorkerCredentialType)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                >
                  {CREDENTIAL_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Card / Licence # *
                  </label>
                  <input
                    type="text"
                    required
                    value={modalCredNumber}
                    onChange={(e) => setModalCredNumber(e.target.value)}
                    placeholder="e.g. HRWL-90412"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Expiry Date
                  </label>
                  <input
                    type="text"
                    value={modalCredExpiry}
                    onChange={(e) => setModalCredExpiry(e.target.value)}
                    placeholder="YYYY-MM-DD or No Expiry"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Card / Certificate Photo
                </label>
                {modalCredImage ? (
                  <div className="relative rounded-md overflow-hidden border border-slate-200">
                    <img
                      src={modalCredImage}
                      alt="Uploaded accreditation preview"
                      className="w-full h-40 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setModalCredImage(null)}
                      className="absolute top-2 right-2 px-2 py-1 text-xs font-medium bg-white/95 text-slate-700 border border-slate-300 rounded"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center gap-1.5 h-32 rounded-md border border-dashed border-slate-300 bg-slate-50 hover:border-orange-500 cursor-pointer">
                    <Upload className="h-5 w-5 text-slate-400" />
                    <span className="text-xs font-medium text-slate-700">
                      Click to upload card photo
                    </span>
                    <span className="text-[11px] text-slate-500">JPG, PNG, or mobile camera photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleImagePick(e, setModalCredImage)}
                    />
                  </label>
                )}
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCredentialModalWorkerId(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md"
                >
                  Save Accreditation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL-SIZE PHOTO LIGHTBOX MODAL */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-[1px] no-print"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightbox(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-lg shadow-2xl max-w-3xl w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">{lightbox.title}</div>
                <div className="text-xs text-slate-500 truncate">{lightbox.subtitle}</div>
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
                aria-label="Close photo preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 bg-slate-950 flex items-center justify-center">
              <img
                src={lightbox.imageUrl}
                alt={lightbox.title}
                className="max-h-[72vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}

      {/* INDUCTION CERTIFICATE & VERIFICATION MODAL */}
      {viewingRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between no-print">
              <div className="flex items-center gap-2">
                <BadgeCheck className="h-5 w-5 text-emerald-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  Digital Site Induction Certificate — {viewingRecord.inductionNumber}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Certificate
                </button>
                <button
                  type="button"
                  onClick={() => setViewingRecord(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
                  aria-label="Close certificate"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <DocumentHeaderBanner
                  branding={branding}
                  documentLabel="Digital Site Safety Induction Record"
                  referenceCode={viewingRecord.inductionNumber}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-md bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <div className="text-slate-500">Worker Name</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {viewingRecord.workerName}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Company / Employer</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{viewingRecord.company}</div>
                </div>
                <div>
                  <div className="text-slate-500">Trade / Role</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{viewingRecord.trade}</div>
                </div>
                <div>
                  <div className="text-slate-500">White Card / Licence</div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5">
                    {viewingRecord.licenceOrWhiteCard}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Emergency Contact</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {viewingRecord.emergencyContactName} ({viewingRecord.emergencyContactPhone})
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Inducted By</div>
                  <div className="font-medium text-slate-900 mt-0.5">
                    {viewingRecord.inductedBy}
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Verified Safety Briefings ({viewingRecord.briefingItems.length}/
                  {viewingRecord.briefingItems.length})
                </h3>
                <div className="border border-slate-200 rounded-md divide-y divide-slate-200">
                  {viewingRecord.briefingItems.map((item) => (
                    <div key={item.id} className="px-4 py-2.5 flex items-start gap-2.5 text-xs">
                      <CheckCircle2 className="h-4 w-4 text-emerald-700 mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-slate-900">{item.title}</div>
                        <div className="text-slate-600 mt-0.5">{item.details}</div>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        {item.category}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 rounded-md border border-slate-200 bg-white space-y-3">
                <div className="text-xs font-semibold text-slate-900">
                  Worker Comprehension Declaration &amp; Digital Signature
                </div>
                <p className="text-xs text-slate-600">
                  Verified that the worker understands all site hazards, mandatory controls, and
                  emergency evacuation procedures for {site.name}.
                </p>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">
                  <div>
                    {viewingRecord.signatureDataUrl ? (
                      <img
                        src={viewingRecord.signatureDataUrl}
                        alt={`Digital signature of ${viewingRecord.workerName}`}
                        className="h-20 border border-slate-200 rounded bg-slate-50 px-3 py-1 object-contain"
                      />
                    ) : (
                      <div className="h-16 px-4 flex items-center border border-dashed border-slate-300 rounded text-xs font-mono text-slate-500">
                        Signed electronically by {viewingRecord.workerName}
                      </div>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 text-right font-mono tabular-nums">
                    <div>Completed: {formatDateTime(viewingRecord.completedAt)}</div>
                    <div>Valid Until: {viewingRecord.expiresAt}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
