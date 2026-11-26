import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_BRANDING, INITIAL_OHS_STORE } from '../data/seedData';
import { AustralianJurisdiction } from '../types/ohs';
import {
  CONSEQUENCE_LABELS,
  LIKELIHOOD_LABELS,
  calculateRiskScore,
  computeSha256,
  createCleanWorkspaceStore,
  createSiteRecord,
  formatBytes,
  formatDateShort,
  formatDateTime,
  generateId,
  getRiskLevel,
  getRiskMatrixCellClass,
  getRiskTextClass,
  getSeverityTextClass,
  validateWorkspaceBackup,
} from '../utils/ohsHelpers';
import {
  COMMERCIAL_PLANS,
  PAID_PLAN_ORDER,
  evaluatePlanQuota,
  formatAudPrice,
  getDefaultTrialSubscription,
  getPlanDefinition,
} from '../utils/subscriptionPlans';
import {
  AUSTRALIAN_JURISDICTIONS,
  JURISDICTION_CODES,
  PCBU_WHS_DISCLAIMER,
  PRIVACY_COLLECTION_NOTICE,
  bumpSwmsVersion,
  calculateRetentionUntil,
  computeSignatureBindingHash,
  getJurisdictionProfile,
} from '../utils/whsCompliance';

describe('ohsHelpers — ID generation', () => {
  it('generates prefixed base36 IDs matching the expected format', () => {
    const prefixes = ['site', 'inc', 'haz', 'swms', 'img'];
    for (const prefix of prefixes) {
      const id = generateId(prefix);
      expect(id).toMatch(new RegExp(`^${prefix}-[a-z0-9]+-[a-z0-9]{1,4}$`));
    }
  });

  it('produces unique IDs across rapid consecutive invocations', () => {
    const ids = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      ids.add(generateId('site'));
    }
    expect(ids.size).toBe(200);
  });
});

describe('ohsHelpers — site creation (createSiteRecord)', () => {
  it('creates a trimmed, jurisdiction-aware Site with populated emergency plan defaults', () => {
    const site = createSiteRecord({
      name: '  Collins Street Tower — L8 Fitout  ',
      address: '  450 Collins St, Melbourne VIC 3000  ',
      projectCode: '  PRJ-VIC-204  ',
      jurisdiction: 'VIC',
      principalContractor: '  Southern Cross Builders  ',
      siteSupervisor: '  Maya Chen  ',
      existingSiteCount: 3,
    });

    expect(site.id).toMatch(/^site-[a-z0-9]+-[a-z0-9]+$/);
    expect(site.name).toBe('Collins Street Tower — L8 Fitout');
    expect(site.address).toBe('450 Collins St, Melbourne VIC 3000');
    expect(site.projectCode).toBe('PRJ-VIC-204');
    expect(site.jurisdiction).toBe('VIC');
    expect(site.principalContractor).toBe('Southern Cross Builders');
    expect(site.siteSupervisor).toBe('Maya Chen');
    expect(site.status).toBe('Active');
    expect(site.emergencyPlan.siteAddress).toBe('450 Collins St, Melbourne VIC 3000');
    expect(site.emergencyPlan.firstAidOfficer).toBe('Maya Chen');
    expect(site.emergencyPlan.fireWarden).toBe('Maya Chen');
    expect(site.emergencyPlan.siteManager).toBe('Maya Chen');
    expect(site.emergencyPlan.emergencyNumber).toContain('000');
    expect(site.emergencyPlan.regulatorHotline).toBe('WorkSafe Victoria — 13 23 60');
  });

  it('applies safe NSW defaults and auto-generated project code when optional fields are omitted', () => {
    const currentYear = new Date().getFullYear();
    const site = createSiteRecord({
      name: 'Parramatta Civic Centre',
      address: '10 Darcy St, Parramatta NSW 2150',
      projectCode: '   ',
      principalContractor: '',
      siteSupervisor: '  ',
      existingSiteCount: 4,
    });

    expect(site.jurisdiction).toBe('NSW');
    expect(site.projectCode).toBe(`PRJ-${currentYear}-134`);
    expect(site.principalContractor).toBe('Principal Contractor TBC');
    expect(site.siteSupervisor).toBe('Site Supervisor');
    expect(site.emergencyPlan.regulatorHotline).toBe('SafeWork NSW — 13 10 50');
  });

  it('throws when required site name or address is empty or whitespace-only', () => {
    expect(() =>
      createSiteRecord({ name: '   ', address: '123 George St, Sydney NSW' })
    ).toThrow(/required/i);
    expect(() =>
      createSiteRecord({ name: 'Tower A', address: '   ' })
    ).toThrow(/required/i);
  });

  it('falls back to NSW profile when given an unrecognized runtime jurisdiction', () => {
    const site = createSiteRecord({
      name: 'Regional Warehouse',
      address: '88 Industrial Dr',
      jurisdiction: 'UNKNOWN' as unknown as AustralianJurisdiction,
    });

    expect(site.jurisdiction).toBe('NSW');
    expect(site.emergencyPlan.regulatorHotline).toBe('SafeWork NSW — 13 10 50');
  });
});

describe('ohsHelpers — risk scoring, formatting, and SHA-256', () => {
  it('calculates and clamps 5x5 risk scores and classifies all 4 risk tiers accurately', () => {
    expect(Object.keys(LIKELIHOOD_LABELS)).toHaveLength(5);
    expect(Object.keys(CONSEQUENCE_LABELS)).toHaveLength(5);

    expect(calculateRiskScore(0, 3)).toBe(1);
    expect(calculateRiskScore(-2, 4)).toBe(1);
    expect(calculateRiskScore(5, 5)).toBe(25);
    expect(calculateRiskScore(10, 10)).toBe(25);

    expect(getRiskLevel(1)).toBe('Low');
    expect(getRiskLevel(4)).toBe('Low');
    expect(getRiskLevel(5)).toBe('Medium');
    expect(getRiskLevel(9)).toBe('Medium');
    expect(getRiskLevel(10)).toBe('High');
    expect(getRiskLevel(14)).toBe('High');
    expect(getRiskLevel(15)).toBe('Extreme');
    expect(getRiskLevel(25)).toBe('Extreme');
  });

  it('returns distinct styling classes for risk levels, matrix cells, and incident severities', () => {
    expect(getRiskTextClass('Extreme')).toContain('text-red-700');
    expect(getRiskTextClass('High')).toContain('text-orange-700');
    expect(getRiskTextClass('Medium')).toContain('text-amber-700');
    expect(getRiskTextClass('Low')).toContain('text-emerald-700');

    expect(getRiskMatrixCellClass(20, true)).toContain('ring-2');
    expect(getRiskMatrixCellClass(20, true)).toContain('bg-red-100');
    expect(getRiskMatrixCellClass(4, false)).toContain('hover:opacity-90');
    expect(getRiskMatrixCellClass(4, false)).toContain('bg-emerald-50');

    expect(getSeverityTextClass('Critical')).toContain('text-red-700');
    expect(getSeverityTextClass('Serious')).toContain('text-orange-700');
    expect(getSeverityTextClass('Moderate')).toContain('text-amber-700');
    expect(getSeverityTextClass('Minor')).toContain('text-slate-600');
  });

  it('formats byte sizes and dates cleanly with safe fallbacks for empty/invalid inputs', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(2.5 * 1024 * 1024)).toBe('2.50 MB');

    expect(formatDateShort('')).toBe('—');
    expect(formatDateShort('not-a-date')).toBe('not-a-date');
    expect(formatDateShort('2026-11-26')).toContain('2026');

    expect(formatDateTime('')).toBe('—');
    expect(formatDateTime('invalid-iso')).toBe('invalid-iso');
    expect(formatDateTime('2026-11-26T09:30:00.000Z')).toContain('2026');
  });

  it('computes deterministic SHA-256 hashes and uses deterministic fallback if SubtleCrypto fails', async () => {
    const hashA = await computeSha256('photo-payload-1');
    const hashA2 = await computeSha256('photo-payload-1');
    const hashB = await computeSha256('photo-payload-2');

    expect(hashA).toBe(hashA2);
    expect(hashA).not.toBe(hashB);
    expect(hashA).toMatch(/^[a-f0-9]{64}$/);

    const digestSpy = vi.spyOn(crypto.subtle, 'digest').mockRejectedValueOnce(new Error('No SubtleCrypto'));
    const fallbackHash = await computeSha256('photo-payload-1');
    expect(fallbackHash).toMatch(/^fallback-[a-f0-9]{8,}$/);
    digestSpy.mockRestore();
  });
});

describe('whsCompliance — jurisdiction profiles & statutory utilities', () => {
  it('resolves complete statutory profiles for all 8 Australian states and territories', () => {
    const expectedRegulators: Record<AustralianJurisdiction, { regulator: string; hotline: string }> = {
      NSW: { regulator: 'SafeWork NSW', hotline: '13 10 50' },
      VIC: { regulator: 'WorkSafe Victoria', hotline: '13 23 60' },
      QLD: { regulator: 'Workplace Health and Safety Queensland', hotline: '1300 362 128' },
      WA: { regulator: 'WorkSafe WA', hotline: '1800 678 198' },
      SA: { regulator: 'SafeWork SA', hotline: '1800 777 209' },
      TAS: { regulator: 'WorkSafe Tasmania', hotline: '1300 366 322' },
      ACT: { regulator: 'WorkSafe ACT', hotline: '02 6207 3000' },
      NT: { regulator: 'NT WorkSafe', hotline: '1800 019 115' },
    };

    expect(JURISDICTION_CODES).toHaveLength(8);
    for (const code of JURISDICTION_CODES) {
      const profile = getJurisdictionProfile(code);
      expect(profile).toEqual(AUSTRALIAN_JURISDICTIONS[code]);
      expect(profile.code).toBe(code);
      expect(profile.regulatorName).toBe(expectedRegulators[code].regulator);
      expect(profile.regulatorHotline).toBe(expectedRegulators[code].hotline);
      expect(profile.stateName.length).toBeGreaterThan(2);
      expect(profile.primaryLegislation.length).toBeGreaterThan(10);
      expect(profile.swmsRegulation.length).toBeGreaterThan(10);
      expect(profile.sdsRegulation.length).toBeGreaterThan(10);
      expect(profile.notifiableCitation.length).toBeGreaterThan(10);
      expect(profile.retentionNote).toContain('5 yrs');
    }
  });

  it('safely defaults to NSW when jurisdiction code is omitted or invalid at runtime', () => {
    expect(getJurisdictionProfile()).toEqual(AUSTRALIAN_JURISDICTIONS.NSW);
    expect(getJurisdictionProfile(undefined)).toEqual(AUSTRALIAN_JURISDICTIONS.NSW);
    expect(getJurisdictionProfile('NZ' as unknown as AustralianJurisdiction)).toEqual(
      AUSTRALIAN_JURISDICTIONS.NSW
    );
  });

  it('calculates statutory retention dates and bumps SWMS version strings reliably', () => {
    expect(calculateRetentionUntil(5, '2026-06-15T00:00:00.000Z')).toBe('2031-06-15');
    expect(calculateRetentionUntil(2, '2026-06-15T00:00:00.000Z')).toBe('2028-06-15');
    expect(calculateRetentionUntil(5)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(calculateRetentionUntil(2, 'not-a-valid-date')).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    expect(bumpSwmsVersion('1.0')).toBe('1.1');
    expect(bumpSwmsVersion('v3.4')).toBe('3.5');
    expect(bumpSwmsVersion('  V2.11  ')).toBe('2.12');
    expect(bumpSwmsVersion('draft')).toBe('1.1');
    expect(bumpSwmsVersion(undefined)).toBe('1.1');
  });

  it('computes tamper-evident signature binding hashes and falls back cleanly if SubtleCrypto fails', async () => {
    const baseInput = {
      documentId: 'SWMS-2026-009',
      version: '1.0',
      signerName: '  Jordan Patel  ',
      signedAt: '2026-11-26T08:00:00.000Z',
      summary: 'Working at Heights',
    };

    const h1 = await computeSignatureBindingHash(baseInput);
    const h2 = await computeSignatureBindingHash({ ...baseInput, signerName: 'Jordan Patel' });
    const hChangedVersion = await computeSignatureBindingHash({ ...baseInput, version: '1.1' });

    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[a-f0-9]{24}$/);
    expect(h1).not.toBe(hChangedVersion);

    const digestSpy = vi.spyOn(crypto.subtle, 'digest').mockRejectedValueOnce(new Error('Unavailable'));
    const fallbackHash = await computeSignatureBindingHash(baseInput);
    expect(fallbackHash).toMatch(/^eta-[a-f0-9]{8}$/);
    digestSpy.mockRestore();

    expect(PRIVACY_COLLECTION_NOTICE).toContain('Privacy Act 1988');
    expect(PCBU_WHS_DISCLAIMER).toContain('PCBU');
  });
});

describe('ohsHelpers — workspace clean-slate onboarding & backup validation', () => {
  it('creates a clean production workspace preserving branding with zero demo records', () => {
    const customBranding = {
      ...DEFAULT_BRANDING,
      companyName: 'Harbour Build Group Pty Ltd',
      address: '88 Harbour Esplanade, Docklands VIC 3008',
    };
    const clean = createCleanWorkspaceStore(customBranding, { jurisdiction: 'VIC' });

    expect(clean.branding.companyName).toBe('Harbour Build Group Pty Ltd');
    expect(clean.sites).toHaveLength(1);
    expect(clean.activeSiteId).toBe(clean.sites[0].id);
    expect(clean.sites[0].jurisdiction).toBe('VIC');
    expect(clean.sites[0].emergencyPlan.regulatorHotline).toBe('WorkSafe Victoria — 13 23 60');
    expect(clean.incidents).toHaveLength(0);
    expect(clean.hazards).toHaveLength(0);
    expect(clean.swms).toHaveLength(0);
    expect(clean.sdsList).toHaveLength(0);
    expect(clean.inductions).toHaveLength(0);
    expect(clean.signOns).toHaveLength(0);
  });

  it('validates and normalizes valid workspace JSON backups while rejecting malformed payloads', () => {
    expect(validateWorkspaceBackup(null, DEFAULT_BRANDING)).toBeNull();
    expect(validateWorkspaceBackup([], DEFAULT_BRANDING)).toBeNull();
    expect(validateWorkspaceBackup({ sites: [] }, DEFAULT_BRANDING)).toBeNull();
    expect(validateWorkspaceBackup({ sites: [{ id: 'bad' }] }, DEFAULT_BRANDING)).toBeNull();

    const restored = validateWorkspaceBackup(
      {
        sites: INITIAL_OHS_STORE.sites.map((s) => ({ ...s, jurisdiction: undefined })),
        activeSiteId: 'non-existent-id',
        incidents: INITIAL_OHS_STORE.incidents,
      },
      DEFAULT_BRANDING
    );

    expect(restored).not.toBeNull();
    expect(restored!.sites).toHaveLength(INITIAL_OHS_STORE.sites.length);
    expect(restored!.sites[0].jurisdiction).toBe('NSW');
    expect(restored!.activeSiteId).toBe(INITIAL_OHS_STORE.sites[0].id);
    expect(restored!.branding.companyName).toBe(DEFAULT_BRANDING.companyName);
    expect(restored!.hazards).toEqual([]);
    expect(restored!.incidents).toHaveLength(INITIAL_OHS_STORE.incidents.length);
  });
});

describe('subscriptionPlans — AUD pricing catalog & quota enforcement', () => {
  it('defines all paid AUD tiers and formats monthly vs annual pricing accurately', () => {
    expect(PAID_PLAN_ORDER).toEqual(['starter', 'contractor', 'builder']);
    expect(formatAudPrice(COMMERCIAL_PLANS.trial, 'monthly')).toBe('$0 AUD');
    expect(formatAudPrice(COMMERCIAL_PLANS.starter, 'monthly')).toBe('$49 AUD');
    expect(formatAudPrice(COMMERCIAL_PLANS.starter, 'annual')).toBe('$39 AUD');
    expect(formatAudPrice(COMMERCIAL_PLANS.contractor, 'monthly')).toBe('$129 AUD');
    expect(formatAudPrice(COMMERCIAL_PLANS.contractor, 'annual')).toBe('$103 AUD');
    expect(formatAudPrice(COMMERCIAL_PLANS.builder, 'annual')).toBe('$239 AUD');
    expect(getPlanDefinition(undefined).id).toBe('trial');
  });

  it('creates a 14-day default trial subscription and enforces active site & seat quotas', () => {
    const fixedNow = new Date('2026-11-01T00:00:00.000Z');
    const trial = getDefaultTrialSubscription(fixedNow);
    expect(trial.planTier).toBe('trial');
    expect(trial.status).toBe('trialing');
    expect(trial.maxActiveSites).toBe(3);
    expect(trial.trialEndsAt.startsWith('2026-11-15')).toBe(true);

    const underLimit = evaluatePlanQuota(trial, { activeSitesCount: 2, teamMembersCount: 2 });
    expect(underLimit.canCreateSite).toBe(true);
    expect(underLimit.isNearSiteLimit).toBe(true);
    expect(underLimit.canInviteMember).toBe(true);

    const atStarterLimit = evaluatePlanQuota(
      {
        ...trial,
        planTier: 'starter',
        status: 'active',
        maxActiveSites: COMMERCIAL_PLANS.starter.maxActiveSites,
        maxTeamMembers: COMMERCIAL_PLANS.starter.maxTeamMembers,
      },
      { activeSitesCount: 2, teamMembersCount: 5 }
    );
    expect(atStarterLimit.canCreateSite).toBe(false);
    expect(atStarterLimit.canInviteMember).toBe(false);

    const builderUnlimited = evaluatePlanQuota(
      {
        ...trial,
        planTier: 'builder',
        status: 'active',
        maxActiveSites: COMMERCIAL_PLANS.builder.maxActiveSites,
        maxTeamMembers: COMMERCIAL_PLANS.builder.maxTeamMembers,
      },
      { activeSitesCount: 45, teamMembersCount: 100 }
    );
    expect(builderUnlimited.canCreateSite).toBe(true);
    expect(builderUnlimited.isNearSiteLimit).toBe(false);
    expect(builderUnlimited.canInviteMember).toBe(true);
  });
});

