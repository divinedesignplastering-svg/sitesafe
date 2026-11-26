import { jsPDF } from 'jspdf';
import {
  CompanyBranding,
  HazardItem,
  IncidentReport,
  InspectionRecord,
  SdsDocument,
  Site,
  SwmsDocument,
} from '../types/ohs';
import {
  calculateRiskScore,
  formatDateShort,
  formatDateTime,
  getRiskLevel,
} from './ohsHelpers';
import { PCBU_WHS_DISCLAIMER, getJurisdictionProfile } from './whsCompliance';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [isNaN(r) ? 15 : r, isNaN(g) ? 23 : g, isNaN(b) ? 42 : b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [isNaN(r) ? 15 : r, isNaN(g) ? 23 : g, isNaN(b) ? 42 : b];
  }
  return [194, 65, 12];
}

function safeImageFormat(dataUrl: string): 'PNG' | 'JPEG' {
  return dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
}

class BrandedPdfBuilder {
  doc: jsPDF;
  branding: CompanyBranding;
  site: Site;
  accent: [number, number, number];
  y: number;
  pageWidth: number;
  pageHeight: number;
  margin: number;
  contentWidth: number;
  docTitle: string;
  docRef: string;

  constructor(branding: CompanyBranding, site: Site, docTitle: string, docRef: string) {
    this.doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    this.branding = branding;
    this.site = site;
    this.accent = hexToRgb(branding.accentColor || '#C2410C');
    this.pageWidth = this.doc.internal.pageSize.getWidth();
    this.pageHeight = this.doc.internal.pageSize.getHeight();
    this.margin = 14;
    this.contentWidth = this.pageWidth - this.margin * 2;
    this.docTitle = docTitle;
    this.docRef = docRef;
    this.y = this.margin;
    this.drawHeader();
  }

  drawHeader() {
    const { doc, branding, margin, contentWidth, accent, pageWidth } = this;
    const style = branding.headerStyle || 'banded';

    if (style === 'banded') {
      doc.setFillColor(accent[0], accent[1], accent[2]);
      doc.rect(0, 0, pageWidth, 26, 'F');

      let leftX = margin;
      if (branding.logoDataUrl && branding.logoDataUrl.startsWith('data:image/')) {
        try {
          doc.setFillColor(255, 255, 255);
          doc.roundedRect(margin, 4, 18, 18, 1.5, 1.5, 'F');
          doc.addImage(
            branding.logoDataUrl,
            safeImageFormat(branding.logoDataUrl),
            margin + 1,
            5,
            16,
            16,
            undefined,
            'FAST'
          );
          leftX += 22;
        } catch {
          // Ignore invalid logo format
        }
      }

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(branding.companyName || 'SiteGuard OHS', leftX, 11);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      const subParts = [branding.abnOrLicense, branding.phone, branding.email].filter(Boolean);
      doc.text(subParts.join('  |  '), leftX, 16.5);
      if (branding.address) {
        doc.text(branding.address, leftX, 21.5);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(this.docTitle, pageWidth - margin, 11, { align: 'right' });
      doc.setFont('courier', 'normal');
      doc.setFontSize(8.5);
      doc.text(this.docRef, pageWidth - margin, 16.5, { align: 'right' });

      this.y = 33;
    } else if (style === 'split') {
      let leftX = margin;
      if (branding.logoDataUrl && branding.logoDataUrl.startsWith('data:image/')) {
        try {
          doc.addImage(
            branding.logoDataUrl,
            safeImageFormat(branding.logoDataUrl),
            margin,
            10,
            18,
            18,
            undefined,
            'FAST'
          );
          leftX += 22;
        } catch {
          // Ignore invalid logo
        }
      }
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(branding.companyName || 'SiteGuard OHS', leftX, 15);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      const infoLine = [branding.abnOrLicense, branding.phone, branding.email].filter(Boolean).join(' · ');
      doc.text(infoLine, leftX, 20.5);
      if (branding.address) doc.text(branding.address, leftX, 25);

      doc.setFillColor(accent[0], accent[1], accent[2]);
      doc.rect(pageWidth - margin - 58, 10, 58, 16, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(this.docTitle, pageWidth - margin - 3, 16.5, { align: 'right' });
      doc.setFont('courier', 'normal');
      doc.setFontSize(8);
      doc.text(this.docRef, pageWidth - margin - 3, 22, { align: 'right' });

      doc.setDrawColor(226, 232, 240);
      doc.line(margin, 31, margin + contentWidth, 31);
      this.y = 37;
    } else {
      // Minimal hairline
      let leftX = margin;
      if (branding.logoDataUrl && branding.logoDataUrl.startsWith('data:image/')) {
        try {
          doc.addImage(
            branding.logoDataUrl,
            safeImageFormat(branding.logoDataUrl),
            margin,
            10,
            16,
            16,
            undefined,
            'FAST'
          );
          leftX += 20;
        } catch {
          // Ignore
        }
      }
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(branding.companyName || 'SiteGuard OHS', leftX, 15);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(
        [branding.abnOrLicense, branding.phone, branding.email].filter(Boolean).join(' · '),
        leftX,
        20.5
      );
      if (branding.address) doc.text(branding.address, leftX, 25);

      doc.setTextColor(accent[0], accent[1], accent[2]);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text(this.docTitle, pageWidth - margin, 15, { align: 'right' });
      doc.setTextColor(71, 85, 105);
      doc.setFont('courier', 'normal');
      doc.setFontSize(8.5);
      doc.text(this.docRef, pageWidth - margin, 20.5, { align: 'right' });

      doc.setDrawColor(accent[0], accent[1], accent[2]);
      doc.setLineWidth(0.7);
      doc.line(margin, 29, margin + contentWidth, 29);
      doc.setLineWidth(0.2);
      this.y = 35;
    }
  }

  ensureSpace(heightNeeded: number) {
    if (this.y + heightNeeded > this.pageHeight - 18) {
      this.doc.addPage();
      this.y = 18;
    }
  }

  addTitleBlock(headline: string, subtitle?: string) {
    this.ensureSpace(16);
    this.doc.setTextColor(15, 23, 42);
    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(13);
    const lines = this.doc.splitTextToSize(headline, this.contentWidth);
    this.doc.text(lines, this.margin, this.y);
    this.y += lines.length * 5.6 + 1;

    if (subtitle) {
      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(8.5);
      this.doc.setTextColor(71, 85, 105);
      const subLines = this.doc.splitTextToSize(subtitle, this.contentWidth);
      this.doc.text(subLines, this.margin, this.y);
      this.y += subLines.length * 4.2 + 3;
    } else {
      this.y += 2;
    }
  }

  addSectionHeading(text: string) {
    this.ensureSpace(12);
    this.y += 2;
    this.doc.setFillColor(241, 245, 249);
    this.doc.rect(this.margin, this.y - 4.2, this.contentWidth, 6.8, 'F');
    this.doc.setTextColor(this.accent[0], this.accent[1], this.accent[2]);
    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(9.5);
    this.doc.text(text, this.margin + 2.5, this.y + 0.4);
    this.y += 6.5;
  }

  addKeyValueGrid(pairs: Array<[string, string]>) {
    const colWidth = this.contentWidth / 2;
    for (let i = 0; i < pairs.length; i += 2) {
      const left = pairs[i];
      const right = pairs[i + 1];
      const leftValLines = this.doc.splitTextToSize(left[1] || '—', colWidth - 6);
      const rightValLines = right
        ? this.doc.splitTextToSize(right[1] || '—', colWidth - 6)
        : [];
      const rowHeight = Math.max(leftValLines.length, rightValLines.length, 1) * 4.2 + 6;
      this.ensureSpace(rowHeight);

      this.doc.setDrawColor(226, 232, 240);
      this.doc.rect(this.margin, this.y, colWidth, rowHeight);
      if (right) {
        this.doc.rect(this.margin + colWidth, this.y, colWidth, rowHeight);
      } else {
        this.doc.rect(this.margin, this.y, this.contentWidth, rowHeight);
      }

      this.doc.setFont('helvetica', 'bold');
      this.doc.setFontSize(7.5);
      this.doc.setTextColor(100, 116, 139);
      this.doc.text(left[0], this.margin + 2.5, this.y + 3.8);

      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(8.5);
      this.doc.setTextColor(15, 23, 42);
      this.doc.text(leftValLines, this.margin + 2.5, this.y + 8);

      if (right) {
        this.doc.setFont('helvetica', 'bold');
        this.doc.setFontSize(7.5);
        this.doc.setTextColor(100, 116, 139);
        this.doc.text(right[0], this.margin + colWidth + 2.5, this.y + 3.8);

        this.doc.setFont('helvetica', 'normal');
        this.doc.setFontSize(8.5);
        this.doc.setTextColor(15, 23, 42);
        this.doc.text(rightValLines, this.margin + colWidth + 2.5, this.y + 8);
      }

      this.y += rowHeight;
    }
    this.y += 3;
  }

  addParagraph(label: string, text: string) {
    const cleanText = text?.trim() || '—';
    const lines = this.doc.splitTextToSize(cleanText, this.contentWidth - 4);
    const needed = lines.length * 4.2 + 8;
    this.ensureSpace(needed);

    this.doc.setFont('helvetica', 'bold');
    this.doc.setFontSize(8);
    this.doc.setTextColor(71, 85, 105);
    this.doc.text(label, this.margin, this.y);
    this.y += 4.2;

    this.doc.setFont('helvetica', 'normal');
    this.doc.setFontSize(8.8);
    this.doc.setTextColor(15, 23, 42);
    this.doc.text(lines, this.margin, this.y);
    this.y += lines.length * 4.2 + 3;
  }

  addTable(headers: string[], colWidths: number[], rows: string[][]) {
    const drawTableHeader = () => {
      this.ensureSpace(10);
      this.doc.setFillColor(15, 23, 42);
      this.doc.rect(this.margin, this.y, this.contentWidth, 7, 'F');
      this.doc.setTextColor(255, 255, 255);
      this.doc.setFont('helvetica', 'bold');
      this.doc.setFontSize(7.8);
      let x = this.margin;
      headers.forEach((h, idx) => {
        this.doc.text(h, x + 2, this.y + 4.7);
        x += colWidths[idx];
      });
      this.y += 7;
    };

    drawTableHeader();

    rows.forEach((row) => {
      const cellLines = row.map((cell, idx) =>
        this.doc.splitTextToSize(cell || '—', Math.max(10, colWidths[idx] - 4))
      );
      const maxLines = Math.max(...cellLines.map((l) => l.length), 1);
      const rowH = maxLines * 3.9 + 4.2;

      if (this.y + rowH > this.pageHeight - 18) {
        this.doc.addPage();
        this.y = 18;
        drawTableHeader();
      }

      this.doc.setDrawColor(226, 232, 240);
      let x = this.margin;
      cellLines.forEach((lines, idx) => {
        this.doc.rect(x, this.y, colWidths[idx], rowH);
        this.doc.setTextColor(15, 23, 42);
        this.doc.setFont('helvetica', 'normal');
        this.doc.setFontSize(8);
        this.doc.text(lines, x + 2, this.y + 4.2);
        x += colWidths[idx];
      });
      this.y += rowH;
    });

    this.y += 3;
  }

  finalizeFooters() {
    const totalPages = this.doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      this.doc.setPage(i);
      const footerY = this.pageHeight - 9;
      this.doc.setDrawColor(226, 232, 240);
      this.doc.line(this.margin, footerY - 3.5, this.pageWidth - this.margin, footerY - 3.5);
      this.doc.setFont('helvetica', 'normal');
      this.doc.setFontSize(7.5);
      this.doc.setTextColor(100, 116, 139);
      const leftFooter = `${this.branding.companyName} · ${this.branding.footerNote || 'Controlled WHS Compliance Document'}`;
      this.doc.text(leftFooter, this.margin, footerY);
      this.doc.text(
        `Page ${i} of ${totalPages}  |  Generated ${formatDateShort(new Date().toISOString())}`,
        this.pageWidth - this.margin,
        footerY,
        { align: 'right' }
      );
    }
  }

  save(filename: string) {
    this.finalizeFooters();
    try {
      const dataUri = this.doc.output('datauristring');
      const commaIdx = dataUri.indexOf(',');
      if (commaIdx !== -1) {
        lastGeneratedPdfRecord = {
          filename,
          base64: dataUri.slice(commaIdx + 1),
        };
      }
    } catch {
      // Non-blocking: download still proceeds even in mocked test environments
    }
    this.doc.save(filename);
  }
}

let lastGeneratedPdfRecord: { filename: string; base64: string } | null = null;

export function getLastGeneratedPdf(): { filename: string; base64: string } | null {
  return lastGeneratedPdfRecord;
}

export function clearLastGeneratedPdf(): void {
  lastGeneratedPdfRecord = null;
}

export function exportSwmsPdf(docData: SwmsDocument, site: Site, branding: CompanyBranding): string {
  const versionLabel = `v${(docData.version || '1.0').replace(/^[vV]/, '')}`;
  const jurisdiction = getJurisdictionProfile(site.jurisdiction);
  const filename = `${docData.referenceCode.toLowerCase()}-${versionLabel}-swms.pdf`;
  const pdf = new BrandedPdfBuilder(
    branding,
    site,
    'SAFE WORK METHOD STATEMENT',
    `${docData.referenceCode} (${versionLabel})`
  );

  pdf.addTitleBlock(
    docData.title,
    `Site: ${site.name} (${site.projectCode}) · ${jurisdiction.code} · Address: ${site.address}`
  );

  const swmsMeta: Array<[string, string]> = [
    ['Principal Contractor', docData.principalContractor || site.principalContractor],
    ['Trade / Scope', docData.trade],
    ['Prepared By & Version', `${docData.preparedBy} · ${versionLabel}`],
    ['Status & Review Date', `${docData.status} · Next review ${formatDateShort(docData.reviewDate)}`],
    [
      'Jurisdiction & Legislation',
      `${jurisdiction.code} (${jurisdiction.primaryLegislation}) · ${docData.legislationRef || jurisdiction.swmsRegulation}`,
    ],
    ['Mandatory PPE', docData.requiredPpe.join(', ') || 'Standard Site PPE'],
  ];
  if (docData.archivedAt || docData.retentionLockedUntil) {
    swmsMeta.push(
      ['Archive Status', docData.archivedAt ? `Archived ${formatDateTime(docData.archivedAt)}` : docData.status],
      [
        'Statutory Retention Lock',
        docData.retentionLockedUntil
          ? `Locked until ${formatDateShort(docData.retentionLockedUntil)} (WHS Reg 304)`
          : '2-Year Minimum Retention',
      ]
    );
  }
  pdf.addKeyValueGrid(swmsMeta);

  if (docData.highRiskActivities.length > 0) {
    pdf.addSectionHeading('High-Risk Construction Work (HRCW) Activities');
    pdf.addParagraph('Applicable Activities', docData.highRiskActivities.map((a) => `• ${a}`).join('\n'));
  }

  pdf.addSectionHeading('Control Implementation, Monitoring & Review Method (WHS Reg 299(2)(c))');
  pdf.addParagraph(
    'Supervision & Verification Protocol',
    docData.monitoringAndReviewMethod?.trim() ||
      'NOT RECORDED — Supervisor must document how control measures will be implemented, monitored, and reviewed before commencing HRCW.'
  );

  pdf.addSectionHeading('Task Sequence, Hazard Identification & Control Measures');
  pdf.addTable(
    ['#', 'Work Task', 'Hazards', 'Init', 'Control Measures', 'Res', 'Role'],
    [9, 32, 34, 15, 58, 15, 19],
    docData.steps.map((s) => {
      const initScore = calculateRiskScore(s.initialLikelihood, s.initialConsequence);
      const resScore = calculateRiskScore(s.residualLikelihood, s.residualConsequence);
      return [
        String(s.stepNumber).padStart(2, '0'),
        s.task,
        s.hazards,
        `${getRiskLevel(initScore)} (${initScore})`,
        s.controls,
        `${getRiskLevel(resScore)} (${resScore})`,
        s.responsibleRole,
      ];
    })
  );

  if (docData.revisionHistory && docData.revisionHistory.length > 0) {
    pdf.addSectionHeading('Document Revision Log (WHS Reg 302)');
    pdf.addTable(
      ['Version', 'Updated', 'Author', 'Summary of Changes'],
      [20, 36, 36, 90],
      docData.revisionHistory.map((rev) => [
        `v${rev.version.replace(/^[vV]/, '')}`,
        formatDateTime(rev.updatedAt),
        rev.updatedBy,
        rev.summary,
      ])
    );
  }

  pdf.addSectionHeading('Worker Consultation & Briefing Sign-Off Register (Electronic Transactions Act)');
  if (docData.signOffs.length === 0) {
    pdf.addParagraph(
      'Declaration',
      'Workers must review this SWMS and sign below prior to commencing high-risk work.'
    );
    pdf.addTable(
      ['Worker Full Name', 'Role / Trade', 'White Card / Licence', 'Signature', 'Date'],
      [44, 34, 34, 46, 24],
      [
        ['', '', '', '', ''],
        ['', '', '', '', ''],
        ['', '', '', '', ''],
      ]
    );
  } else {
    pdf.addTable(
      ['Worker Full Name', 'Role / Trade', 'White Card / Licence', 'Ver', 'Signed & Binding Hash'],
      [38, 30, 32, 16, 66],
      docData.signOffs.map((so) => [
        so.workerName,
        so.role,
        so.licenseOrCard,
        `v${(so.documentVersion || docData.version || '1.0').replace(/^[vV]/, '')}`,
        `${formatDateTime(so.signedAt)}${so.bindingHash ? `\nSHA-256: ${so.bindingHash}` : ''}`,
      ])
    );

    const signedWithImages = docData.signOffs.filter((s) => s.signatureDataUrl);
    if (signedWithImages.length > 0) {
      pdf.ensureSpace(26);
      pdf.doc.setFont('helvetica', 'bold');
      pdf.doc.setFontSize(8);
      pdf.doc.setTextColor(71, 85, 105);
      pdf.doc.text('Captured Digital Signatures', pdf.margin, pdf.y);
      pdf.y += 3;

      let x = pdf.margin;
      signedWithImages.forEach((so) => {
        if (x + 42 > pdf.pageWidth - pdf.margin) {
          x = pdf.margin;
          pdf.y += 22;
          pdf.ensureSpace(22);
        }
        pdf.doc.setDrawColor(226, 232, 240);
        pdf.doc.rect(x, pdf.y, 40, 18);
        if (so.signatureDataUrl) {
          try {
            pdf.doc.addImage(so.signatureDataUrl, 'PNG', x + 2, pdf.y + 1, 36, 11, undefined, 'FAST');
          } catch {
            // Skip invalid signature
          }
        }
        pdf.doc.setFont('helvetica', 'normal');
        pdf.doc.setFontSize(6.8);
        pdf.doc.setTextColor(71, 85, 105);
        pdf.doc.text(so.workerName.slice(0, 22), x + 2, pdf.y + 16);
        x += 44;
      });
      pdf.y += 22;
    }
  }

  pdf.ensureSpace(12);
  pdf.doc.setFont('helvetica', 'italic');
  pdf.doc.setFontSize(7.2);
  pdf.doc.setTextColor(100, 116, 139);
  pdf.doc.text(pdf.doc.splitTextToSize(PCBU_WHS_DISCLAIMER, pdf.contentWidth), pdf.margin, pdf.y);

  pdf.save(filename);
  return filename;
}

export function exportSdsPdf(sds: SdsDocument, site: Site, branding: CompanyBranding): string {
  const filename = `${sds.referenceCode.toLowerCase()}-sds.pdf`;
  const jurisdiction = getJurisdictionProfile(site.jurisdiction);
  const pdf = new BrandedPdfBuilder(
    branding,
    site,
    'HAZARDOUS CHEMICAL REGISTER & SDS',
    `${sds.referenceCode} · ${jurisdiction.code}`
  );

  pdf.addTitleBlock(
    sds.productName,
    `Manufacturer / Supplier: ${sds.manufacturer} · Site: ${site.name} (${site.projectCode})`
  );

  const officialPdfStatus = sds.manufacturerPdfName
    ? `Attached: ${sds.manufacturerPdfName}${
        sds.manufacturerPdfUploadedAt
          ? ` (Uploaded ${formatDateShort(sds.manufacturerPdfUploadedAt)})`
          : ''
      }`
    : `MISSING — Attach official manufacturer 16-section SDS PDF (${jurisdiction.sdsRegulation})`;

  pdf.addKeyValueGrid([
    ['GHS Signal Word', sds.signalWord],
    ['UN Number & DG Class', `${sds.unNumber || 'Not Regulated'} · ${sds.dgClass || 'Non-DG'}`],
    ['Site Storage Location', sds.storageLocation],
    ['Max Quantity Held on Site', sds.maxQuantity],
    ['Supplier Phone', sds.supplierPhone],
    ['24/7 Emergency / Poisons', sds.emergencyPhone],
    ['SDS Issue Date', formatDateShort(sds.issueDate)],
    [
      '5-Year Review Expiry & Status',
      `${formatDateShort(sds.expiryDate)} (${sds.status}${
        sds.archivedAt ? ` · Archived ${formatDateShort(sds.archivedAt)}` : ''
      })`,
    ],
    ['Official 16-Section SDS PDF', officialPdfStatus],
    ['Applicable WHS Regulation', `${jurisdiction.code} · ${jurisdiction.sdsRegulation}`],
  ]);

  pdf.addSectionHeading('Hazard Identification & Mandatory PPE');
  pdf.addParagraph(
    'GHS Hazard Statements',
    sds.hazardStatements.length > 0
      ? sds.hazardStatements.map((h) => `• ${h}`).join('\n')
      : 'Non-hazardous according to GHS criteria.'
  );
  pdf.addParagraph('Required Personal Protective Equipment (PPE)', sds.requiredPpe.join(' · ') || 'Standard Site PPE');

  pdf.addSectionHeading('First Aid Measures');
  pdf.addKeyValueGrid([
    ['Eye Contact', sds.firstAidEye],
    ['Skin Contact', sds.firstAidSkin],
    ['Inhalation', sds.firstAidInhalation],
    ['Ingestion', sds.firstAidIngestion],
  ]);

  pdf.addSectionHeading('Emergency Response, Handling & Disposal');
  pdf.addParagraph('Accidental Release / Spill Containment', sds.spillProcedure);
  pdf.addParagraph('Fire-Fighting Measures', sds.fireProcedure);
  pdf.addParagraph('Safe Handling & Storage Controls', sds.handlingStorage);
  pdf.addParagraph('Waste Disposal & Environmental Controls', sds.disposalNotes);

  pdf.ensureSpace(12);
  pdf.doc.setFont('helvetica', 'italic');
  pdf.doc.setFontSize(7.2);
  pdf.doc.setTextColor(100, 116, 139);
  pdf.doc.text(
    pdf.doc.splitTextToSize(
      `Notice: This sheet is a Hazardous Chemical Register Summary. Under ${jurisdiction.sdsRegulation}, the unaltered 16-section SDS issued by the Australian manufacturer or importer must remain readily accessible to workers. ${PCBU_WHS_DISCLAIMER}`,
      pdf.contentWidth
    ),
    pdf.margin,
    pdf.y
  );

  pdf.save(filename);
  return filename;
}

export function exportInspectionPdf(
  record: InspectionRecord,
  site: Site,
  branding: CompanyBranding
): string {
  const filename = `${record.referenceCode.toLowerCase()}-${record.assessmentType}-prestart.pdf`;
  const docLabel =
    record.assessmentType === 'plant'
      ? 'PLANT & EQUIPMENT PRE-START'
      : 'SITE PRE-START ASSESSMENT';

  const pdf = new BrandedPdfBuilder(branding, site, docLabel, record.referenceCode);

  pdf.addTitleBlock(
    record.templateName,
    `Site: ${site.name} (${site.projectCode}) · Completed ${formatDateTime(record.completedAt)}`
  );

  const metaPairs: Array<[string, string]> = [
    ['Inspector / Operator', record.inspector],
    ['Date & Area / Zone', `${formatDateShort(record.inspectionDate)} · ${record.area}`],
    ['Compliance Pass Rate', `${record.passRate}% (${record.failedCount} failed items)`],
    ['Site Address', site.address],
  ];

  if (record.plantDetails) {
    metaPairs.push(
      ['Plant / Equipment Name', record.plantDetails.assetName || '—'],
      ['Make & Model', record.plantDetails.makeModel || '—'],
      ['Serial / Rego / Plant ID', record.plantDetails.serialOrRego || '—'],
      ['Next Service / Test Due', formatDateShort(record.plantDetails.serviceDueDate)],
      ['Operator Licence / VOC', record.plantDetails.operatorLicence || '—'],
      ['Operational Verdict', record.plantDetails.verdict]
    );
  }

  pdf.addKeyValueGrid(metaPairs);

  pdf.addSectionHeading('Pre-Start Inspection Checklist');
  pdf.addTable(
    ['#', 'Category', 'Inspection Checkpoint', 'Result', 'Notes / Defect Action'],
    [9, 32, 75, 18, 48],
    record.items.map((item, idx) => [
      String(idx + 1).padStart(2, '0'),
      item.category,
      item.prompt,
      item.result,
      item.linkedHazardId
        ? `${item.notes ? item.notes + ' ' : ''}[Hazard ${item.linkedHazardId}]`
        : item.notes || '—',
    ])
  );

  if (record.overallNotes) {
    pdf.addSectionHeading('Overall Assessment Notes & Follow-Up');
    pdf.addParagraph('Remarks', record.overallNotes);
  }

  if (record.signatureDataUrl) {
    pdf.ensureSpace(28);
    pdf.addSectionHeading('Inspector / Operator Sign-Off');
    pdf.doc.setDrawColor(226, 232, 240);
    pdf.doc.rect(pdf.margin, pdf.y, 64, 20);
    try {
      pdf.doc.addImage(record.signatureDataUrl, 'PNG', pdf.margin + 2, pdf.y + 1, 60, 14, undefined, 'FAST');
    } catch {
      // Skip invalid image
    }
    pdf.doc.setFont('helvetica', 'normal');
    pdf.doc.setFontSize(7.5);
    pdf.doc.setTextColor(71, 85, 105);
    pdf.doc.text(
      `Signed by ${record.inspector} · ${formatDateTime(record.completedAt)}`,
      pdf.margin + 68,
      pdf.y + 10
    );
    pdf.y += 24;
  }

  pdf.save(filename);
  return filename;
}

export function exportIncidentPdf(
  incident: IncidentReport,
  site: Site,
  branding: CompanyBranding
): string {
  const filename = `${incident.referenceCode.toLowerCase()}-incident-report.pdf`;
  const jurisdiction = getJurisdictionProfile(site.jurisdiction);
  const pdf = new BrandedPdfBuilder(
    branding,
    site,
    'OHS INCIDENT & AUDIT REPORT',
    `${incident.referenceCode} · ${jurisdiction.code}`
  );

  pdf.addTitleBlock(
    incident.title,
    `Site: ${site.name} (${site.projectCode}) · ${incident.incidentType} · Severity: ${incident.severity}`
  );

  pdf.addKeyValueGrid([
    ['Incident Date & Time', `${formatDateShort(incident.incidentDate)} at ${incident.incidentTime}`],
    ['Site Location / Zone', incident.location],
    [
      'GPS Coordinates',
      incident.gps
        ? `${incident.gps.latitude}, ${incident.gps.longitude}${
            incident.gps.accuracyMeters !== null ? ` (±${incident.gps.accuracyMeters}m)` : ''
          }`
        : 'Not tagged',
    ],
    ['Reported By', incident.reportedBy],
    ['Status & Notifiable Flag', `${incident.status} · Regulator Notifiable: ${incident.notifiable ? 'YES' : 'No'}`],
    ['Persons Involved', incident.personsInvolved],
    ['Witnesses', incident.witnesses],
    ['WHS Jurisdiction', `${jurisdiction.code} · ${jurisdiction.primaryLegislation}`],
  ]);

  if (incident.notifiable) {
    const nd = incident.notifiableDetails;
    pdf.addSectionHeading(`Notifiable Incident Statutory Record (${jurisdiction.notifiableCitation})`);
    pdf.addKeyValueGrid([
      [
        'WHS Regulator & Hotline',
        `${nd?.regulatorName || jurisdiction.regulatorName} · ${nd?.regulatorHotline || jurisdiction.regulatorHotline}`,
      ],
      ['Regulator Reference #', nd?.referenceNumber || 'PENDING — Immediate phone notification required'],
      ['Notified Date & Time', nd?.notifiedAt ? formatDateTime(nd.notifiedAt) : 'Not recorded'],
      ['Notified By', nd?.notifiedBy || 'Not recorded'],
      [
        'Site Preservation (s. 39)',
        nd?.sitePreservedConfirmed
          ? 'CONFIRMED — Incident scene preserved pending inspector release'
          : 'UNCONFIRMED — Site must not be disturbed except to render aid / make safe',
      ],
      [
        '5-Year Statutory Retention Lock',
        incident.retentionLockedUntil
          ? `Locked until ${formatDateShort(incident.retentionLockedUntil)}`
          : '5-year statutory retention applies',
      ],
    ]);
    if (nd?.sitePreservedNotes) {
      pdf.addParagraph('Scene Preservation & Inspector Release Notes', nd.sitePreservedNotes);
    }
  }

  pdf.addSectionHeading('Event Description & Immediate Actions');
  pdf.addParagraph('Detailed Description', incident.description);
  pdf.addParagraph('Immediate Containment / First Aid Taken', incident.immediateActions || 'None recorded');

  pdf.addSectionHeading('Investigation & Corrective Actions');
  pdf.addParagraph('Root Cause Findings', incident.rootCause || 'Pending investigation');
  pdf.addParagraph('Corrective & Preventative Actions', incident.correctiveActions || 'Pending assignment');

  if (incident.photos.length > 0) {
    pdf.addSectionHeading(`Photographic Evidence (${incident.photos.length})`);
    incident.photos.forEach((photo) => {
      pdf.ensureSpace(46);
      try {
        pdf.doc.addImage(
          photo.dataUrl,
          safeImageFormat(photo.dataUrl),
          pdf.margin,
          pdf.y,
          56,
          36,
          undefined,
          'FAST'
        );
      } catch {
        // Skip invalid image
      }
      pdf.doc.setFont('helvetica', 'bold');
      pdf.doc.setFontSize(8.5);
      pdf.doc.setTextColor(15, 23, 42);
      pdf.doc.text(photo.caption || photo.fileName, pdf.margin + 60, pdf.y + 6);
      pdf.doc.setFont('courier', 'normal');
      pdf.doc.setFontSize(7.5);
      pdf.doc.setTextColor(71, 85, 105);
      pdf.doc.text(`Captured: ${formatDateTime(photo.capturedAt)}`, pdf.margin + 60, pdf.y + 12);
      pdf.doc.text(`SHA-256: ${photo.sha256.slice(0, 44)}`, pdf.margin + 60, pdf.y + 17.5);
      pdf.y += 40;
    });
  }

  pdf.addSectionHeading('Immutable Audit Trail');
  pdf.addTable(
    ['Timestamp', 'Actor', 'Action', 'Details'],
    [36, 32, 34, 80],
    incident.auditLog.map((ev) => [formatDateTime(ev.timestamp), ev.actor, ev.action, ev.details])
  );

  pdf.ensureSpace(12);
  pdf.doc.setFont('helvetica', 'italic');
  pdf.doc.setFontSize(7.2);
  pdf.doc.setTextColor(100, 116, 139);
  pdf.doc.text(pdf.doc.splitTextToSize(PCBU_WHS_DISCLAIMER, pdf.contentWidth), pdf.margin, pdf.y);

  pdf.save(filename);
  return filename;
}

export interface SiteEmergencyHazardReportOptions {
  workersOnSiteCount?: number;
}

/**
 * Generates and downloads a branded, print-ready A4 PDF report containing
 * the active site's Emergency Response Plan and Active Hazard Summary using jsPDF.
 */
export function exportSiteEmergencyAndHazardReportPdf(
  site: Site,
  hazards: HazardItem[],
  branding: CompanyBranding,
  options?: SiteEmergencyHazardReportOptions
): string {
  const safeCode = (site.projectCode || site.id || 'site')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-');
  const filename = `${safeCode}-emergency-plan-hazard-summary.pdf`;
  const jurisdiction = getJurisdictionProfile(site.jurisdiction);
  const generatedStamp = formatDateTime(new Date().toISOString());

  const pdf = new BrandedPdfBuilder(
    branding,
    site,
    'EMERGENCY PLAN & HAZARD SUMMARY',
    `${site.projectCode} · ${jurisdiction.code}`
  );

  pdf.addTitleBlock(
    `${site.name} — Site Emergency Plan & Active Hazard Summary`,
    `Address: ${site.address} · Principal Contractor: ${site.principalContractor} · Generated ${generatedStamp}`
  );

  // Urgent Emergency Strip
  pdf.ensureSpace(16);
  pdf.doc.setFillColor(153, 27, 27);
  pdf.doc.rect(pdf.margin, pdf.y, pdf.contentWidth, 12.5, 'F');
  pdf.doc.setTextColor(255, 255, 255);
  pdf.doc.setFont('helvetica', 'bold');
  pdf.doc.setFontSize(9.5);
  pdf.doc.text(
    `EMERGENCY SERVICES: ${site.emergencyPlan.emergencyNumber || '000 (Police / Fire / Ambulance)'}`,
    pdf.margin + 3.5,
    pdf.y + 5
  );
  pdf.doc.setFont('helvetica', 'normal');
  pdf.doc.setFontSize(7.8);
  pdf.doc.text(
    `Assembly Point: ${site.emergencyPlan.assemblyPoint}  |  WHS Regulator (${jurisdiction.code}): ${jurisdiction.regulatorName} ${jurisdiction.regulatorHotline}`,
    pdf.margin + 3.5,
    pdf.y + 9.8
  );
  pdf.y += 16;

  // Section 1: Site & Emergency Response Plan
  pdf.addSectionHeading('1. Site Emergency Plan & Key Response Contacts');
  const planMeta: Array<[string, string]> = [
    ['Site Supervisor', site.siteSupervisor || '—'],
    ['Site Manager & Phone', `${site.emergencyPlan.siteManager} · ${site.emergencyPlan.siteManagerPhone}`],
    ['First Aid Officer & Phone', `${site.emergencyPlan.firstAidOfficer} · ${site.emergencyPlan.firstAidPhone}`],
    ['Fire / Evacuation Warden', `${site.emergencyPlan.fireWarden} · ${site.emergencyPlan.fireWardenPhone}`],
    ['Emergency Assembly Point', site.emergencyPlan.assemblyPoint],
    ['Site Address (For 000 Responders)', site.emergencyPlan.siteAddress || site.address],
    [
      'Nearest Hospital Emergency Dept',
      `${site.emergencyPlan.nearestHospital}${site.emergencyPlan.hospitalAddress ? ` — ${site.emergencyPlan.hospitalAddress}` : ''}`,
    ],
    [
      `Notifiable Incident Regulator (${jurisdiction.code})`,
      `${site.emergencyPlan.regulatorHotline || `${jurisdiction.regulatorName} — ${jurisdiction.regulatorHotline}`} (${jurisdiction.notifiableCitation})`,
    ],
  ];

  if (typeof options?.workersOnSiteCount === 'number') {
    planMeta.push(
      ['Active WHS Legislation', jurisdiction.primaryLegislation],
      ['Personnel Currently Signed On', `${options.workersOnSiteCount} worker(s) on live muster roll`]
    );
  }

  pdf.addKeyValueGrid(planMeta);
  pdf.addParagraph('Evacuation & Emergency Procedure', site.emergencyPlan.evacuationNotes);

  // Section 2: Active Hazard Summary & Risk Profile
  const siteHazards = hazards.filter((h) => h.siteId === site.id);
  const activeHazards = siteHazards
    .filter((h) => h.status !== 'Closed')
    .sort(
      (a, b) =>
        calculateRiskScore(b.likelihood, b.consequence) -
        calculateRiskScore(a.likelihood, a.consequence)
    );
  const closedCount = siteHazards.length - activeHazards.length;

  let extremeCount = 0;
  let highCount = 0;
  let mediumCount = 0;
  let lowCount = 0;
  for (const h of activeHazards) {
    const lvl = getRiskLevel(calculateRiskScore(h.likelihood, h.consequence));
    if (lvl === 'Extreme') extremeCount += 1;
    else if (lvl === 'High') highCount += 1;
    else if (lvl === 'Medium') mediumCount += 1;
    else lowCount += 1;
  }

  pdf.addSectionHeading(`2. Active Site Hazard Summary (${activeHazards.length} Open / Active)`);
  pdf.addKeyValueGrid([
    ['Total Active Hazards', `${activeHazards.length} active (${closedCount} closed)`],
    ['Extreme / High Risk Hazards', `${extremeCount} Extreme · ${highCount} High`],
    ['Medium / Low Risk Hazards', `${mediumCount} Medium · ${lowCount} Low`],
    ['Risk Evaluation Standard', '5×5 Likelihood × Consequence Matrix & Hierarchy of Controls'],
  ]);

  if (activeHazards.length === 0) {
    pdf.addParagraph(
      'Active Hazard Register Status',
      'No open or active hazards are currently recorded for this site. Supervisors must re-issue this noticeboard report immediately if new site hazards are identified.'
    );
  } else {
    pdf.addSectionHeading('3. Active Hazard Register & Mandatory Control Measures');
    pdf.addTable(
      ['Ref', 'Hazard & Zone', 'Risk Rating', 'Control Hierarchy & Measure', 'Owner & Due', 'Status'],
      [23, 41, 22, 56, 25, 15],
      activeHazards.map((haz) => {
        const score = calculateRiskScore(haz.likelihood, haz.consequence);
        const level = getRiskLevel(score);
        return [
          haz.referenceCode,
          `${haz.title}\nZone: ${haz.location}\n(${haz.category})`,
          `${level}\n${score}/25 (L${haz.likelihood}×C${haz.consequence})`,
          `[${haz.controlType}]\n${haz.controlMeasure}`,
          `${haz.assignedTo}\nDue: ${formatDateShort(haz.dueDate)}`,
          haz.status,
        ];
      })
    );
  }

  // Section 4: Noticeboard Verification & Statutory Note
  pdf.addSectionHeading('Noticeboard Display & Supervisor Verification');
  pdf.addKeyValueGrid([
    ['Verified By (Site Supervisor)', site.siteSupervisor || '___________________________'],
    ['Date Posted on Site Board', formatDateShort(new Date().toISOString())],
    ['Supervisor Signature', '___________________________'],
    ['Statutory Note', `${jurisdiction.code} · ${jurisdiction.primaryLegislation}`],
  ]);

  pdf.ensureSpace(12);
  pdf.doc.setFont('helvetica', 'italic');
  pdf.doc.setFontSize(7.3);
  pdf.doc.setTextColor(100, 116, 139);
  const disclaimerLines = pdf.doc.splitTextToSize(PCBU_WHS_DISCLAIMER, pdf.contentWidth);
  pdf.doc.text(disclaimerLines, pdf.margin, pdf.y);
  pdf.y += disclaimerLines.length * 3.6 + 2;

  pdf.save(filename);
  return filename;
}
