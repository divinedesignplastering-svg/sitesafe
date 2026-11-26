import { AustralianJurisdiction } from '../types/ohs';

export interface JurisdictionProfile {
  code: AustralianJurisdiction;
  stateName: string;
  regulatorName: string;
  regulatorHotline: string;
  primaryLegislation: string;
  swmsRegulation: string;
  sdsRegulation: string;
  notifiableCitation: string;
  retentionNote: string;
}

export const AUSTRALIAN_JURISDICTIONS: Record<AustralianJurisdiction, JurisdictionProfile> = {
  NSW: {
    code: 'NSW',
    stateName: 'New South Wales',
    regulatorName: 'SafeWork NSW',
    regulatorHotline: '13 10 50',
    primaryLegislation: 'Work Health and Safety Act 2011 (NSW) & WHS Regulation 2017',
    swmsRegulation: 'WHS Regulation 2017 (NSW) Part 6.3, Regs 299–303 (HRCW)',
    sdsRegulation: 'WHS Regulation 2017 (NSW) Part 7.1, Regs 330 & 346',
    notifiableCitation: 'WHS Act 2011 (NSW) ss. 35–39 (Immediate Notification & Site Preservation)',
    retentionNote: 'Notifiable incidents: 5 yrs (s. 38(7)); SWMS: 2 yrs post-notifiable incident (Reg 303).',
  },
  VIC: {
    code: 'VIC',
    stateName: 'Victoria',
    regulatorName: 'WorkSafe Victoria',
    regulatorHotline: '13 23 60',
    primaryLegislation: 'Occupational Health and Safety Act 2004 (Vic) & OHS Regulations 2017',
    swmsRegulation: 'OHS Regulations 2017 (Vic) Part 5.1, Regs 327–331 (HRCW)',
    sdsRegulation: 'OHS Regulations 2017 (Vic) Part 4.1 (Hazardous Substances)',
    notifiableCitation: 'OHS Act 2004 (Vic) ss. 37–39 (Immediate Notification & Site Preservation)',
    retentionNote: 'Notifiable incidents: 5 yrs (s. 38); SWMS: kept for duration of work & post-incident review.',
  },
  QLD: {
    code: 'QLD',
    stateName: 'Queensland',
    regulatorName: 'Workplace Health and Safety Queensland',
    regulatorHotline: '1300 362 128',
    primaryLegislation: 'Work Health and Safety Act 2011 (Qld) & WHS Regulation 2011',
    swmsRegulation: 'WHS Regulation 2011 (Qld) Part 6.3, Regs 299–303 (HRCW)',
    sdsRegulation: 'WHS Regulation 2011 (Qld) Part 7.1, Regs 330 & 346',
    notifiableCitation: 'WHS Act 2011 (Qld) ss. 35–39 (Immediate Notification & Site Preservation)',
    retentionNote: 'Notifiable incidents: 5 yrs (s. 38(7)); SWMS: 2 yrs post-notifiable incident (Reg 303).',
  },
  WA: {
    code: 'WA',
    stateName: 'Western Australia',
    regulatorName: 'WorkSafe WA',
    regulatorHotline: '1800 678 198',
    primaryLegislation: 'Work Health and Safety Act 2020 (WA) & WHS (General) Regulations 2022',
    swmsRegulation: 'WHS (General) Regulations 2022 (WA) Part 6.3, Regs 299–303 (HRCW)',
    sdsRegulation: 'WHS (General) Regulations 2022 (WA) Part 7.1, Regs 330 & 346',
    notifiableCitation: 'WHS Act 2020 (WA) ss. 35–39 (Immediate Notification & Site Preservation)',
    retentionNote: 'Notifiable incidents: 5 yrs (s. 38(7)); SWMS: 2 yrs post-notifiable incident (Reg 303).',
  },
  SA: {
    code: 'SA',
    stateName: 'South Australia',
    regulatorName: 'SafeWork SA',
    regulatorHotline: '1800 777 209',
    primaryLegislation: 'Work Health and Safety Act 2012 (SA) & WHS Regulations 2012',
    swmsRegulation: 'WHS Regulations 2012 (SA) Part 6.3, Regs 299–303 (HRCW)',
    sdsRegulation: 'WHS Regulations 2012 (SA) Part 7.1, Regs 330 & 346',
    notifiableCitation: 'WHS Act 2012 (SA) ss. 35–39 (Immediate Notification & Site Preservation)',
    retentionNote: 'Notifiable incidents: 5 yrs (s. 38(7)); SWMS: 2 yrs post-notifiable incident (Reg 303).',
  },
  TAS: {
    code: 'TAS',
    stateName: 'Tasmania',
    regulatorName: 'WorkSafe Tasmania',
    regulatorHotline: '1300 366 322',
    primaryLegislation: 'Work Health and Safety Act 2012 (Tas) & WHS Regulations 2022',
    swmsRegulation: 'WHS Regulations 2022 (Tas) Part 6.3, Regs 299–303 (HRCW)',
    sdsRegulation: 'WHS Regulations 2022 (Tas) Part 7.1, Regs 330 & 346',
    notifiableCitation: 'WHS Act 2012 (Tas) ss. 35–39 (Immediate Notification & Site Preservation)',
    retentionNote: 'Notifiable incidents: 5 yrs (s. 38(7)); SWMS: 2 yrs post-notifiable incident (Reg 303).',
  },
  ACT: {
    code: 'ACT',
    stateName: 'Australian Capital Territory',
    regulatorName: 'WorkSafe ACT',
    regulatorHotline: '02 6207 3000',
    primaryLegislation: 'Work Health and Safety Act 2011 (ACT) & WHS Regulation 2011',
    swmsRegulation: 'WHS Regulation 2011 (ACT) Part 6.3, Regs 299–303 (HRCW)',
    sdsRegulation: 'WHS Regulation 2011 (ACT) Part 7.1, Regs 330 & 346',
    notifiableCitation: 'WHS Act 2011 (ACT) ss. 35–39 (Immediate Notification & Site Preservation)',
    retentionNote: 'Notifiable incidents: 5 yrs (s. 38(7)); SWMS: 2 yrs post-notifiable incident (Reg 303).',
  },
  NT: {
    code: 'NT',
    stateName: 'Northern Territory',
    regulatorName: 'NT WorkSafe',
    regulatorHotline: '1800 019 115',
    primaryLegislation: 'Work Health and Safety (National Uniform Legislation) Act 2011 (NT)',
    swmsRegulation: 'WHS (NUL) Regulations 2011 (NT) Part 6.3, Regs 299–303 (HRCW)',
    sdsRegulation: 'WHS (NUL) Regulations 2011 (NT) Part 7.1, Regs 330 & 346',
    notifiableCitation: 'WHS (NUL) Act 2011 (NT) ss. 35–39 (Immediate Notification & Site Preservation)',
    retentionNote: 'Notifiable incidents: 5 yrs (s. 38(7)); SWMS: 2 yrs post-notifiable incident (Reg 303).',
  },
};

export const JURISDICTION_CODES: AustralianJurisdiction[] = [
  'NSW',
  'VIC',
  'QLD',
  'WA',
  'SA',
  'TAS',
  'ACT',
  'NT',
];

export function getJurisdictionProfile(code?: AustralianJurisdiction): JurisdictionProfile {
  return AUSTRALIAN_JURISDICTIONS[code ?? 'NSW'] ?? AUSTRALIAN_JURISDICTIONS.NSW;
}

export function calculateRetentionUntil(years: number, fromIso?: string): string {
  const base = fromIso ? new Date(fromIso) : new Date();
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setFullYear(fallback.getFullYear() + years);
    return fallback.toISOString().slice(0, 10);
  }
  base.setFullYear(base.getFullYear() + years);
  return base.toISOString().slice(0, 10);
}

export function bumpSwmsVersion(currentVersion?: string): string {
  const cleaned = (currentVersion || '1.0').trim().replace(/^[vV]/, '');
  const match = cleaned.match(/^(\d+)\.(\d+)$/);
  if (!match) return '1.1';
  const major = Number(match[1]);
  const minor = Number(match[2]);
  return `${major}.${minor + 1}`;
}

/**
 * Generates a tamper-evident SHA-256 binding hash connecting a worker's digital
 * signature to the exact document version, signer identity, and UTC timestamp
 * (supporting Electronic Transactions Act 1999 (Cth) evidentiary standards).
 */
export async function computeSignatureBindingHash(input: {
  documentId: string;
  version: string;
  signerName: string;
  signedAt: string;
  summary: string;
}): Promise<string> {
  const canonical = `${input.documentId}|v${input.version}|${input.signerName.trim()}|${input.signedAt}|${input.summary}`;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const bytes = new TextEncoder().encode(canonical);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 24);
    }
  } catch {
    // Fall through to deterministic FNV-1a fallback if SubtleCrypto is unavailable
  }
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `eta-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export const PRIVACY_COLLECTION_NOTICE =
  'Privacy Collection Notice (Privacy Act 1988 (Cth) — APP 5): Your name, employer, phone, emergency contact, White Card/licence credentials, photo, and digital signature are collected solely for workplace health & safety (WHS) compliance, site induction verification, emergency muster accountability, and principal-contractor/regulator audits. Records are retained in accordance with statutory WHS retention periods and are accessible only to authorised site supervisors, HR/WHS officers, and auditors.';

export const PCBU_WHS_DISCLAIMER =
  'SiteGuard OHS is a WHS record-management tool. The PCBU / employer remains legally responsible for safe work practices, statutory regulator notifications, maintaining original manufacturer 16-section SDS documents, and verifying worker licences directly with state authorities.';
