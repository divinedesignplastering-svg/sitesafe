import type {
  CompanyBranding,
  HazardItem,
  IncidentReport,
  InspectionRecord,
  SdsDocument,
  Site,
  SwmsDocument,
} from '../types/ohs';
import type { SiteEmergencyHazardReportOptions } from './pdfGenerator';

/**
 * Dynamically imports the jsPDF engine only when the user initiates a PDF export,
 * keeping the initial mobile application bundle small while preserving full PWA offline support.
 */
export async function exportSwmsPdfAsync(
  docData: SwmsDocument,
  site: Site,
  branding: CompanyBranding
): Promise<string> {
  const { exportSwmsPdf } = await import('./pdfGenerator');
  return exportSwmsPdf(docData, site, branding);
}

export async function exportSdsPdfAsync(
  sds: SdsDocument,
  site: Site,
  branding: CompanyBranding
): Promise<string> {
  const { exportSdsPdf } = await import('./pdfGenerator');
  return exportSdsPdf(sds, site, branding);
}

export async function exportInspectionPdfAsync(
  record: InspectionRecord,
  site: Site,
  branding: CompanyBranding
): Promise<string> {
  const { exportInspectionPdf } = await import('./pdfGenerator');
  return exportInspectionPdf(record, site, branding);
}

export async function exportIncidentPdfAsync(
  incident: IncidentReport,
  site: Site,
  branding: CompanyBranding
): Promise<string> {
  const { exportIncidentPdf } = await import('./pdfGenerator');
  return exportIncidentPdf(incident, site, branding);
}

export async function exportSiteEmergencyAndHazardReportPdfAsync(
  site: Site,
  hazards: HazardItem[],
  branding: CompanyBranding,
  options?: SiteEmergencyHazardReportOptions
): Promise<string> {
  const { exportSiteEmergencyAndHazardReportPdf } = await import('./pdfGenerator');
  return exportSiteEmergencyAndHazardReportPdf(site, hazards, branding, options);
}

export async function getLastGeneratedPdfAsync(): Promise<{
  filename: string;
  base64: string;
} | null> {
  const { getLastGeneratedPdf } = await import('./pdfGenerator');
  return getLastGeneratedPdf();
}

export async function exportGateQrPosterPdfAsync(params: {
  site: Site;
  branding: CompanyBranding;
  targetUrl: string;
  targetMode: 'mobile-signon' | 'induction';
  gateLabel?: string;
  qrDataUrl?: string;
}): Promise<string> {
  const { jsPDF } = await import('jspdf');
  let qrImage = params.qrDataUrl || '';
  if (!qrImage) {
    const QRCode = (await import('qrcode')).default;
    qrImage = await QRCode.toDataURL(params.targetUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 640,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
  }

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const accentHex = params.branding.accentColor || '#C2410C';

  // Top branded header banner
  pdf.setFillColor(accentHex);
  pdf.rect(0, 0, pageW, 38, 'F');

  pdf.setTextColor('#FFFFFF');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.text(params.branding.companyName, pageW / 2, 16, { align: 'center' });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11);
  pdf.text(
    params.targetMode === 'mobile-signon'
      ? 'MANDATORY SITE SIGN-ON & ATTENDANCE REGISTER'
      : 'MANDATORY DIGITAL SITE SAFETY INDUCTION',
    pageW / 2,
    26,
    { align: 'center' }
  );
  if (params.gateLabel?.trim()) {
    pdf.setFontSize(9.5);
    pdf.text(params.gateLabel.trim().toUpperCase(), pageW / 2, 33, { align: 'center' });
  }

  // Site Identity block
  pdf.setTextColor('#0F172A');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(22);
  pdf.text(
    params.targetMode === 'mobile-signon' ? 'SCAN TO SIGN ON TO SITE' : 'SCAN FOR SITE INDUCTION',
    pageW / 2,
    56,
    { align: 'center' }
  );

  pdf.setFontSize(14);
  pdf.text(params.site.name, pageW / 2, 67, { align: 'center' });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10.5);
  pdf.setTextColor('#475569');
  pdf.text(
    `${params.site.projectCode}  ·  ${params.site.address}`,
    pageW / 2,
    74,
    { align: 'center' }
  );

  // Framed QR Code
  const qrSize = 104;
  const qrX = (pageW - qrSize) / 2;
  const qrY = 84;
  pdf.setDrawColor('#CBD5E1');
  pdf.setLineWidth(0.7);
  pdf.roundedRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 12, 4, 4, 'S');
  pdf.addImage(qrImage, 'PNG', qrX, qrY, qrSize, qrSize);

  // Instructions
  pdf.setTextColor('#0F172A');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.text('Point your phone camera at the QR code above', pageW / 2, 206, {
    align: 'center',
  });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor('#475569');
  pdf.text(
    params.targetMode === 'mobile-signon'
      ? 'All workers, contractors, and visitors must sign in on arrival and sign out before leaving.'
      : 'All new workers must complete the digital safety briefing and sign before entering the work zone.',
    pageW / 2,
    213,
    { align: 'center' }
  );

  // Emergency info footer box
  pdf.setFillColor('#F8FAFC');
  pdf.setDrawColor('#CBD5E1');
  pdf.roundedRect(18, 224, pageW - 36, 48, 3, 3, 'FD');

  pdf.setTextColor('#0F172A');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text('SITE EMERGENCY SUMMARY', 25, 233);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.text(`Assembly Point: ${params.site.emergencyPlan.assemblyPoint}`, 25, 241);
  pdf.text(
    `Site Manager: ${params.site.emergencyPlan.siteManager} (${params.site.emergencyPlan.siteManagerPhone})`,
    25,
    248
  );
  pdf.text(
    `First Aid Officer: ${params.site.emergencyPlan.firstAidOfficer} (${params.site.emergencyPlan.firstAidPhone})`,
    25,
    255
  );
  pdf.text(`Emergency Services: ${params.site.emergencyPlan.emergencyNumber}`, 25, 262);

  // Footer URL
  pdf.setFontSize(8);
  pdf.setTextColor('#64748B');
  pdf.text(params.targetUrl, pageW / 2, 282, { align: 'center' });

  const filename = `site-gate-poster-${params.site.projectCode}-${params.targetMode}.pdf`;
  pdf.save(filename);
  return filename;
}


