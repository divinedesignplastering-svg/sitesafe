import { beforeEach, describe, expect, it, vi } from 'vitest';

interface CapturedPdf {
  filename: string;
  pages: number;
  rawPdfText: string;
  byteLength: number;
}

const captured = vi.hoisted<CapturedPdf[]>(() => []);

vi.mock('jspdf', async (importOriginal) => {
  const actual = await importOriginal<typeof import('jspdf')>();
  class InterceptedJsPDF extends actual.jsPDF {
    constructor(...args: ConstructorParameters<typeof actual.jsPDF>) {
      super(...args);
      this.save = ((filename?: string) => {
        const arrayBuf = this.output('arraybuffer');
        const raw = this.output();
        captured.push({
          filename: filename || 'unknown.pdf',
          pages: this.getNumberOfPages(),
          rawPdfText: raw.replace(/\\([()\\])/g, '$1'),
          byteLength: arrayBuf.byteLength,
        });
        return this;
      }) as unknown as typeof this.save;
    }
  }
  return {
    ...actual,
    jsPDF: InterceptedJsPDF,
    default: InterceptedJsPDF,
  };
});

import { INITIAL_OHS_STORE } from '../data/seedData';
import {
  exportIncidentPdf,
  exportInspectionPdf,
  exportSdsPdf,
  exportSiteEmergencyAndHazardReportPdf,
  exportSwmsPdf,
} from '../utils/pdfGenerator';

describe('Branded jsPDF Statutory Report Generators', () => {
  beforeEach(() => {
    captured.length = 0;
  });

  const site = INITIAL_OHS_STORE.sites[0];
  const branding = INITIAL_OHS_STORE.branding;

  it('exports Emergency Plan & Active Hazard Summary PDF for active, empty, and multi-page sites', () => {
    const activeSiteHazard = INITIAL_OHS_STORE.hazards.find(
      (h) => h.siteId === site.id && h.status !== 'Closed'
    )!;
    const file1 = exportSiteEmergencyAndHazardReportPdf(site, INITIAL_OHS_STORE.hazards, branding, {
      workersOnSiteCount: 5,
    });
    expect(file1).toBe('prj-2026-114-emergency-plan-hazard-summary.pdf');
    expect(captured[0].rawPdfText.startsWith('%PDF-')).toBe(true);
    expect(captured[0].byteLength).toBeGreaterThan(2000);
    expect(captured[0].rawPdfText).toContain('EMERGENCY PLAN & HAZARD SUMMARY');
    expect(captured[0].rawPdfText).toContain('SafeWork NSW');
    expect(captured[0].rawPdfText).toContain(activeSiteHazard.referenceCode);

    // Empty hazard site
    exportSiteEmergencyAndHazardReportPdf({ ...site, id: 'empty-site', projectCode: 'PRJ-EMPTY' }, [], branding);
    expect(captured[1].pages).toBe(1);
    expect(captured[1].rawPdfText).toContain('No open or active hazards');

    // 25-hazard pagination stress test
    const stressHazards = Array.from({ length: 25 }, (_, i) => ({
      ...INITIAL_OHS_STORE.hazards[0],
      id: `stress-${i}`,
      referenceCode: `HAZ-STRESS-${String(i + 1).padStart(2, '0')}`,
      title: `Multi-page pagination check hazard #${i + 1}`,
    }));
    exportSiteEmergencyAndHazardReportPdf(site, stressHazards, branding, { workersOnSiteCount: 12 });
    expect(captured[2].pages).toBeGreaterThanOrEqual(3);
  });

  it('exports SWMS PDF with version, Reg 299(2)(c) monitoring method, revision log, and SHA-256 signature binding hash', () => {
    const swmsDoc = {
      ...INITIAL_OHS_STORE.swms[0],
      version: '1.2',
      retentionLockedUntil: '2028-11-26',
    };
    const file = exportSwmsPdf(swmsDoc, site, branding);
    expect(file).toBe('swms-2026-004-v1.2-swms.pdf');
    expect(captured[0].rawPdfText.startsWith('%PDF-')).toBe(true);
    expect(captured[0].rawPdfText).toContain('WHS Reg 299(2)(c)');
    expect(captured[0].rawPdfText).toContain('v1.2');
    expect(captured[0].rawPdfText).toContain('a94c11f8e203b719d4f012ca');
  });

  it('exports Notifiable Incident PDF with WHS Act ss. 38-39 regulator details and 5-year retention lock', () => {
    const notifiableIncident = {
      ...INITIAL_OHS_STORE.incidents[0],
      notifiable: true,
      retentionLockedUntil: '2031-11-24',
      notifiableDetails: {
        regulatorName: 'SafeWork NSW',
        regulatorHotline: '13 10 50',
        referenceNumber: 'SW-NSW-998812',
        notifiedAt: '2026-11-24T11:10:00.000Z',
        notifiedBy: 'Callum Reid',
        sitePreservedConfirmed: true,
        sitePreservedNotes: 'Barricaded Level 14 East Grid E4 pending inspector clearance.',
      },
    };
    const file = exportIncidentPdf(notifiableIncident, site, branding);
    expect(file).toBe('inc-2026-014-incident-report.pdf');
    expect(captured[0].rawPdfText.startsWith('%PDF-')).toBe(true);
    expect(captured[0].rawPdfText).toContain('SW-NSW-998812');
    expect(captured[0].rawPdfText).toContain('Site Preservation');
    expect(captured[0].rawPdfText).toContain('5-Year Statutory Retention Lock');
  });

  it('exports SDS PDF with Hazardous Chemical Register labelling and WHS Reg 330 official PDF status', () => {
    const file = exportSdsPdf(INITIAL_OHS_STORE.sdsList[0], site, branding);
    expect(file).toBe('sds-2026-001-sds.pdf');
    expect(captured[0].rawPdfText.startsWith('%PDF-')).toBe(true);
    expect(captured[0].rawPdfText).toContain('HAZARDOUS CHEMICAL REGISTER');
    expect(captured[0].rawPdfText).toContain('CSR-Gyprock-BaseCoat-45-Official-16Sec-SDS.pdf');
  });

  it('exports Plant Pre-Start Inspection PDF cleanly', () => {
    const file = exportInspectionPdf(INITIAL_OHS_STORE.inspections[1], site, branding);
    expect(file).toBe('plt-2026-031-plant-prestart.pdf');
    expect(captured[0].rawPdfText.startsWith('%PDF-')).toBe(true);
    expect(captured[0].rawPdfText).toContain('Skyjack SJIII 3219');
  });
});
