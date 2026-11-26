import { describe, expect, it } from 'vitest';
import { INITIAL_OHS_STORE } from '../data/seedData';
import { OhsStore } from '../types/ohs';
import { collectWorkspaceExpiryAlerts, evaluateExpiryDate } from '../utils/expiryHelpers';
import { scanWorkspaceForHrAudit } from '../utils/hrAuditHelpers';
import { calculateRiskScore, getRiskLevel } from '../utils/ohsHelpers';
import {
  AUSTRALIAN_JURISDICTIONS,
  JURISDICTION_CODES,
  bumpSwmsVersion,
  calculateRetentionUntil,
  computeSignatureBindingHash,
  getJurisdictionProfile,
} from '../utils/whsCompliance';

describe('Australian WHS Compliance Utilities', () => {
  it('provides accurate statutory profiles for all 8 Australian states and territories', () => {
    expect(JURISDICTION_CODES).toEqual(['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT']);
    for (const code of JURISDICTION_CODES) {
      const profile = AUSTRALIAN_JURISDICTIONS[code];
      expect(profile.regulatorName.length).toBeGreaterThan(3);
      expect(profile.regulatorHotline.length).toBeGreaterThan(5);
      expect(profile.primaryLegislation.length).toBeGreaterThan(5);
      expect(profile.notifiableCitation.length).toBeGreaterThan(5);
    }
    expect(getJurisdictionProfile('VIC').regulatorName).toBe('WorkSafe Victoria');
    expect(getJurisdictionProfile(undefined).code).toBe('NSW');
  });

  it('bumps SWMS version strings cleanly with or without leading v prefix', () => {
    expect(bumpSwmsVersion('1.0')).toBe('1.1');
    expect(bumpSwmsVersion('v1.0')).toBe('1.1');
    expect(bumpSwmsVersion('V2.9')).toBe('2.10');
    expect(bumpSwmsVersion('')).toBe('1.1');
    expect(bumpSwmsVersion(undefined)).toBe('1.1');
  });

  it('calculates 2-year and 5-year statutory retention lock dates accurately', () => {
    expect(calculateRetentionUntil(2, '2026-11-26')).toBe('2028-11-26');
    expect(calculateRetentionUntil(5, '2026-11-26')).toBe('2031-11-26');
    expect(calculateRetentionUntil(2, 'invalid-date')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('produces deterministic SHA-256 signature binding hashes sensitive to document version', async () => {
    const h1 = await computeSignatureBindingHash({
      documentId: 'SWMS-2026-004',
      version: '1.0',
      signerName: 'Liam O’Connor',
      signedAt: '2026-11-26T00:00:00.000Z',
      summary: 'Working at Heights',
    });
    const h2 = await computeSignatureBindingHash({
      documentId: 'SWMS-2026-004',
      version: '1.0',
      signerName: 'Liam O’Connor',
      signedAt: '2026-11-26T00:00:00.000Z',
      summary: 'Working at Heights',
    });
    const h3 = await computeSignatureBindingHash({
      documentId: 'SWMS-2026-004',
      version: '1.1',
      signerName: 'Liam O’Connor',
      signedAt: '2026-11-26T00:00:00.000Z',
      summary: 'Working at Heights',
    });
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1.length).toBeGreaterThanOrEqual(12);
  });
});

describe('5x5 Risk Matrix & Credential Expiry Alerts', () => {
  it('evaluates 5x5 risk scores and severity tiers accurately', () => {
    expect(calculateRiskScore(5, 5)).toBe(25);
    expect(getRiskLevel(25)).toBe('Extreme');
    expect(getRiskLevel(16)).toBe('Extreme');
    expect(getRiskLevel(12)).toBe('High');
    expect(getRiskLevel(6)).toBe('Medium');
    expect(getRiskLevel(4)).toBe('Low');
  });

  it('flags expired (Red) and due within 30 days (Yellow) credentials at exact boundaries', () => {
    const today = new Date('2026-11-26T09:00:00.000Z');
    expect(evaluateExpiryDate('2026-11-25', today).status).toBe('expired');
    expect(evaluateExpiryDate('2026-11-26', today).status).toBe('expiring-soon');
    expect(evaluateExpiryDate('2026-12-26', today).status).toBe('expiring-soon');
    expect(evaluateExpiryDate('2026-12-27', today).status).toBe('valid');
    expect(evaluateExpiryDate('No Expiry', today).status).toBe('no-expiry');
  });

  it('detects illustrative White Card and trade licence alerts in seed workspace', () => {
    const alerts = collectWorkspaceExpiryAlerts(INITIAL_OHS_STORE, new Date('2026-11-26T09:00:00.000Z'));
    expect(alerts.filter((a) => a.status === 'expired').length).toBe(2);
    expect(alerts.filter((a) => a.status === 'expiring-soon').length).toBe(3);
  });
});

describe('HR Compliance Audit Scanner', () => {
  it('maintains a clean default seed baseline with only 1 intentional SDS PDF action item', () => {
    const scanned = scanWorkspaceForHrAudit(INITIAL_OHS_STORE);
    const flagged = scanned.filter((item) => item.missingFields.length > 0);
    expect(flagged).toHaveLength(1);
    expect(flagged[0].referenceCode).toBe('SDS-2026-003');
    expect(flagged[0].missingFields[0]).toContain('Official Manufacturer 16-Section SDS PDF');
  });

  it('flags missing WHS Act ss. 38-39 notifiable regulator details and SWMS Reg 299(2)(c) monitoring method', () => {
    const modifiedStore: OhsStore = {
      ...INITIAL_OHS_STORE,
      incidents: [
        {
          ...INITIAL_OHS_STORE.incidents[0],
          notifiable: true,
          notifiableDetails: {
            regulatorName: 'SafeWork NSW',
            regulatorHotline: '13 10 50',
            referenceNumber: '',
            notifiedAt: '',
            notifiedBy: '',
            sitePreservedConfirmed: false,
            sitePreservedNotes: '',
          },
        },
      ],
      swms: [
        {
          ...INITIAL_OHS_STORE.swms[0],
          monitoringAndReviewMethod: '',
        },
      ],
    };

    const scanned = scanWorkspaceForHrAudit(modifiedStore);
    const incItem = scanned.find((r) => r.recordId === modifiedStore.incidents[0].id);
    const swmsItem = scanned.find((r) => r.recordId === modifiedStore.swms[0].id);

    expect(incItem?.missingFields).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Regulator Notification Reference'),
        expect.stringContaining('Site Preservation'),
      ])
    );
    expect(swmsItem?.missingFields).toEqual(
      expect.arrayContaining([expect.stringContaining('Control Monitoring & Review Method')])
    );
  });
});
