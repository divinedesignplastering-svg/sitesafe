import {
  AustralianJurisdiction,
  CompanyBranding,
  IncidentPhoto,
  IncidentSeverity,
  OhsStore,
  RiskLevel,
  Site,
} from '../types/ohs';
import { getJurisdictionProfile } from './whsCompliance';

export const LIKELIHOOD_LABELS: Record<number, string> = {
  1: 'Rare',
  2: 'Unlikely',
  3: 'Possible',
  4: 'Likely',
  5: 'Almost Certain',
};

export const CONSEQUENCE_LABELS: Record<number, string> = {
  1: 'Insignificant',
  2: 'Minor',
  3: 'Moderate',
  4: 'Major',
  5: 'Catastrophic',
};

export function calculateRiskScore(likelihood: number, consequence: number): number {
  return Math.max(1, Math.min(25, likelihood * consequence));
}

export function getRiskLevel(score: number): RiskLevel {
  if (score >= 15) return 'Extreme';
  if (score >= 10) return 'High';
  if (score >= 5) return 'Medium';
  return 'Low';
}

export function getRiskTextClass(level: RiskLevel): string {
  switch (level) {
    case 'Extreme':
      return 'text-red-700 font-semibold';
    case 'High':
      return 'text-orange-700 font-semibold';
    case 'Medium':
      return 'text-amber-700 font-medium';
    case 'Low':
      return 'text-emerald-700 font-medium';
  }
}

export function getRiskMatrixCellClass(score: number, selected: boolean): string {
  const level = getRiskLevel(score);
  const base = selected
    ? 'ring-2 ring-slate-900 ring-offset-1 font-semibold'
    : 'hover:opacity-90';
  switch (level) {
    case 'Extreme':
      return `${base} bg-red-100 text-red-900 border-red-200`;
    case 'High':
      return `${base} bg-orange-100 text-orange-900 border-orange-200`;
    case 'Medium':
      return `${base} bg-amber-50 text-amber-900 border-amber-200`;
    case 'Low':
      return `${base} bg-emerald-50 text-emerald-900 border-emerald-200`;
  }
}

export function getSeverityTextClass(severity: IncidentSeverity): string {
  switch (severity) {
    case 'Critical':
      return 'text-red-700 font-semibold';
    case 'Serious':
      return 'text-orange-700 font-semibold';
    case 'Moderate':
      return 'text-amber-700 font-medium';
    case 'Minor':
      return 'text-slate-600 font-medium';
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-AU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(dateStr: string): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-AU', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface CreateSiteInput {
  name: string;
  address: string;
  projectCode?: string;
  jurisdiction?: AustralianJurisdiction;
  principalContractor?: string;
  siteSupervisor?: string;
  existingSiteCount?: number;
}

export function createSiteRecord(input: CreateSiteInput): Site {
  const trimmedName = input.name.trim();
  const trimmedAddress = input.address.trim();
  if (!trimmedName || !trimmedAddress) {
    throw new Error('Site name and address are required to create a site.');
  }

  const jurisdictionProfile = getJurisdictionProfile(input.jurisdiction);
  const supervisor = input.siteSupervisor?.trim() || 'Site Supervisor';
  const existingCount = Math.max(0, input.existingSiteCount ?? 0);
  const projectCode =
    input.projectCode?.trim() || `PRJ-${new Date().getFullYear()}-${existingCount + 130}`;

  return {
    id: generateId('site'),
    name: trimmedName,
    projectCode,
    address: trimmedAddress,
    jurisdiction: jurisdictionProfile.code,
    principalContractor: input.principalContractor?.trim() || 'Principal Contractor TBC',
    siteSupervisor: supervisor,
    status: 'Active',
    emergencyPlan: {
      assemblyPoint: 'Main Site Entry Gate — Safe Muster Area',
      siteAddress: trimmedAddress,
      firstAidOfficer: supervisor,
      firstAidPhone: 'TBC',
      fireWarden: supervisor,
      fireWardenPhone: 'TBC',
      siteManager: supervisor,
      siteManagerPhone: 'TBC',
      nearestHospital: 'Local Public Hospital Emergency Dept',
      hospitalAddress: 'Confirm local emergency department address before mobilisation',
      emergencyNumber: '000 (Police / Fire / Ambulance)',
      regulatorHotline: `${jurisdictionProfile.regulatorName} — ${jurisdictionProfile.regulatorHotline}`,
      evacuationNotes:
        'Stop work, make tools safe, exit via nearest clear egress path, and report to the Assembly Point for muster count.',
    },
  };
}

export function createCleanWorkspaceStore(
  currentBranding: CompanyBranding,
  siteInput?: Partial<CreateSiteInput>
): OhsStore {
  const initialSite = createSiteRecord({
    name: siteInput?.name || 'Primary Project Site',
    address: siteInput?.address || currentBranding.address || 'Site Address TBC',
    projectCode: siteInput?.projectCode || `PRJ-${new Date().getFullYear()}-001`,
    jurisdiction: siteInput?.jurisdiction || 'NSW',
    principalContractor: siteInput?.principalContractor || currentBranding.companyName || 'Principal Contractor TBC',
    siteSupervisor: siteInput?.siteSupervisor || currentBranding.safetyContact || 'Site Supervisor',
    existingSiteCount: 0,
  });

  return {
    branding: { ...currentBranding },
    sites: [initialSite],
    activeSiteId: initialSite.id,
    customTemplates: [],
    checklistDrafts: [],
    incidents: [],
    hazards: [],
    inspections: [],
    toolboxTalks: [],
    correctiveActions: [],
    swms: [],
    sdsList: [],
    inductions: [],
    signOns: [],
    floorPlanMarkers: [],
    floorPlanImages: {},
    hrAuditMeta: {},
    hrAuditLogs: [],
  };
}

export function validateWorkspaceBackup(
  raw: unknown,
  fallbackBranding: CompanyBranding
): OhsStore | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const candidate = raw as Partial<OhsStore>;

  if (!Array.isArray(candidate.sites) || candidate.sites.length === 0) return null;
  const validSites = candidate.sites.filter(
    (s): s is Site =>
      Boolean(s) &&
      typeof s === 'object' &&
      typeof s.id === 'string' &&
      s.id.trim().length > 0 &&
      typeof s.name === 'string' &&
      s.name.trim().length > 0 &&
      Boolean(s.emergencyPlan) &&
      typeof s.emergencyPlan === 'object'
  );
  if (validSites.length === 0) return null;

  const normalizedSites = validSites.map((s) => ({
    ...s,
    jurisdiction: getJurisdictionProfile(s.jurisdiction).code,
  }));

  const activeSiteId = normalizedSites.some((s) => s.id === candidate.activeSiteId)
    ? (candidate.activeSiteId as string)
    : normalizedSites[0].id;

  const branding: CompanyBranding =
    candidate.branding &&
    typeof candidate.branding === 'object' &&
    typeof candidate.branding.companyName === 'string'
      ? { ...fallbackBranding, ...candidate.branding }
      : { ...fallbackBranding };

  return {
    branding,
    sites: normalizedSites,
    activeSiteId,
    customTemplates: Array.isArray(candidate.customTemplates) ? candidate.customTemplates : [],
    checklistDrafts: Array.isArray(candidate.checklistDrafts) ? candidate.checklistDrafts : [],
    incidents: Array.isArray(candidate.incidents) ? candidate.incidents : [],
    hazards: Array.isArray(candidate.hazards) ? candidate.hazards : [],
    inspections: Array.isArray(candidate.inspections) ? candidate.inspections : [],
    toolboxTalks: Array.isArray(candidate.toolboxTalks) ? candidate.toolboxTalks : [],
    correctiveActions: Array.isArray(candidate.correctiveActions) ? candidate.correctiveActions : [],
    swms: Array.isArray(candidate.swms) ? candidate.swms : [],
    sdsList: Array.isArray(candidate.sdsList) ? candidate.sdsList : [],
    inductions: Array.isArray(candidate.inductions) ? candidate.inductions : [],
    signOns: Array.isArray(candidate.signOns) ? candidate.signOns : [],
    floorPlanMarkers: Array.isArray(candidate.floorPlanMarkers) ? candidate.floorPlanMarkers : [],
    floorPlanImages:
      candidate.floorPlanImages && typeof candidate.floorPlanImages === 'object'
        ? candidate.floorPlanImages
        : {},
    hrAuditMeta:
      candidate.hrAuditMeta && typeof candidate.hrAuditMeta === 'object'
        ? candidate.hrAuditMeta
        : {},
    hrAuditLogs: Array.isArray(candidate.hrAuditLogs) ? candidate.hrAuditLogs : [],
  };
}

export async function computeSha256(input: string): Promise<string> {
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    // Fallback deterministic checksum if SubtleCrypto is unavailable
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      hash = (hash << 5) - hash + input.charCodeAt(i);
      hash |= 0;
    }
    return `fallback-${Math.abs(hash).toString(16).padStart(8, '0')}`;
  }
}

export function compressImageFile(file: File, maxDimension = 1280, quality = 0.8): Promise<{ dataUrl: string; sizeBytes: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const originalDataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve({ dataUrl: originalDataUrl, sizeBytes: file.size });
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: originalDataUrl, sizeBytes: file.size });
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        const approxBytes = Math.round((compressed.length * 3) / 4);
        resolve({ dataUrl: compressed, sizeBytes: approxBytes });
      };
      img.src = originalDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function processUploadedPhoto(file: File): Promise<IncidentPhoto> {
  const { dataUrl, sizeBytes } = await compressImageFile(file);
  const sha256 = await computeSha256(dataUrl);
  return {
    id: generateId('img'),
    fileName: file.name,
    mimeType: 'image/jpeg',
    sizeBytes,
    dataUrl,
    caption: '',
    capturedAt: new Date().toISOString(),
    sha256,
  };
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean>>): void {
  const escapeCell = (value: string | number | boolean) => {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
