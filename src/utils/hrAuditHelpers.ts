import { HrAuditStatus, HrRecordAuditMeta, OhsStore } from '../types/ohs';

export type AuditRecordCategory =
  | 'incident'
  | 'hazard'
  | 'inspection'
  | 'swms'
  | 'sds'
  | 'signOn'
  | 'emergencyPlan';

export interface HrAuditItem {
  id: string; // matches record id (or `emg-${siteId}` for site emergency plan)
  recordId: string;
  category: AuditRecordCategory;
  categoryLabel: string;
  siteId: string;
  siteName: string;
  referenceCode: string;
  title: string;
  status: string;
  missingFields: string[];
  completenessPct: number;
  hrAuditStatus: HrAuditStatus;
  hrAuditNotes: string;
  hrReviewedBy: string;
  hrReviewedAt: string;
}

const isBlankOrTbc = (val: string | undefined | null): boolean => {
  if (!val) return true;
  const cleaned = val.trim().toLowerCase();
  return (
    cleaned.length === 0 ||
    cleaned === '—' ||
    cleaned === '-' ||
    cleaned === 'tbc' ||
    cleaned === 'none' ||
    cleaned === 'none listed' ||
    cleaned === 'not specified' ||
    cleaned === 'ind-pending'
  );
};

export function scanWorkspaceForHrAudit(store: OhsStore): HrAuditItem[] {
  const siteMap = new Map(store.sites.map((s) => [s.id, s]));
  const items: HrAuditItem[] = [];

  const resolveMeta = (
    key: string,
    missingCount: number
  ): Pick<HrAuditItem, 'hrAuditStatus' | 'hrAuditNotes' | 'hrReviewedBy' | 'hrReviewedAt'> => {
    const meta: HrRecordAuditMeta | undefined = store.hrAuditMeta[key];
    if (meta) {
      return {
        hrAuditStatus:
          meta.hrAuditStatus === 'Verified' && missingCount > 0
            ? 'Missing Data'
            : meta.hrAuditStatus,
        hrAuditNotes: meta.hrAuditNotes,
        hrReviewedBy: meta.hrReviewedBy,
        hrReviewedAt: meta.hrReviewedAt,
      };
    }
    return {
      hrAuditStatus: missingCount > 0 ? 'Missing Data' : 'Pending Review',
      hrAuditNotes: '',
      hrReviewedBy: '',
      hrReviewedAt: '',
    };
  };

  // 1. Incidents
  for (const inc of store.incidents) {
    const missing: string[] = [];
    if (!inc.gps) missing.push('GPS Coordinates');
    if (isBlankOrTbc(inc.personsInvolved)) missing.push('Persons Involved');
    if (isBlankOrTbc(inc.witnesses)) missing.push('Witnesses');
    if (isBlankOrTbc(inc.immediateActions)) missing.push('Immediate Actions');
    if (isBlankOrTbc(inc.rootCause)) missing.push('Root Cause Findings');
    if (isBlankOrTbc(inc.correctiveActions)) missing.push('Corrective Actions');
    if (inc.notifiable) {
      if (isBlankOrTbc(inc.notifiableDetails?.referenceNumber)) {
        missing.push('Regulator Notification Reference # (WHS Act s. 38)');
      }
      if (!inc.notifiableDetails?.sitePreservedConfirmed) {
        missing.push('Site Preservation Confirmation (WHS Act s. 39)');
      }
    }

    const totalChecks = inc.notifiable ? 8 : 6;
    const completenessPct = Math.round(((totalChecks - missing.length) / totalChecks) * 100);
    items.push({
      id: inc.id,
      recordId: inc.id,
      category: 'incident',
      categoryLabel: 'Incident Report',
      siteId: inc.siteId,
      siteName: siteMap.get(inc.siteId)?.name ?? 'Unknown Site',
      referenceCode: inc.referenceCode,
      title: inc.title,
      status: inc.status,
      missingFields: missing,
      completenessPct,
      ...resolveMeta(inc.id, missing.length),
    });
  }

  // 2. Hazards
  for (const haz of store.hazards) {
    const missing: string[] = [];
    if (isBlankOrTbc(haz.controlMeasure)) missing.push('Control Measure');
    if (isBlankOrTbc(haz.assignedTo)) missing.push('Assigned Owner');
    if (isBlankOrTbc(haz.dueDate)) missing.push('Target Due Date');
    if (isBlankOrTbc(haz.location)) missing.push('Location');

    const totalChecks = 4;
    const completenessPct = Math.round(((totalChecks - missing.length) / totalChecks) * 100);
    items.push({
      id: haz.id,
      recordId: haz.id,
      category: 'hazard',
      categoryLabel: 'Hazard Register',
      siteId: haz.siteId,
      siteName: siteMap.get(haz.siteId)?.name ?? 'Unknown Site',
      referenceCode: haz.referenceCode,
      title: haz.title,
      status: haz.status,
      missingFields: missing,
      completenessPct,
      ...resolveMeta(haz.id, missing.length),
    });
  }

  // 3. Checklists / Pre-Start Assessments
  for (const ins of store.inspections) {
    const missing: string[] = [];
    if (!ins.signatureDataUrl) missing.push('Inspector Signature');
    if (ins.failedCount > 0 && isBlankOrTbc(ins.overallNotes)) {
      missing.push('Follow-Up Notes for Failed Items');
    }
    if (ins.assessmentType === 'plant' && isBlankOrTbc(ins.plantDetails?.serialOrRego)) {
      missing.push('Plant Serial / Rego ID');
    }
    if (ins.assessmentType === 'plant' && isBlankOrTbc(ins.plantDetails?.operatorLicence)) {
      missing.push('Operator Licence / VOC');
    }

    const totalChecks = ins.assessmentType === 'plant' ? 4 : 2;
    const completenessPct = Math.round(((totalChecks - missing.length) / totalChecks) * 100);
    items.push({
      id: ins.id,
      recordId: ins.id,
      category: 'inspection',
      categoryLabel: 'Safety Checklist',
      siteId: ins.siteId,
      siteName: siteMap.get(ins.siteId)?.name ?? 'Unknown Site',
      referenceCode: ins.referenceCode,
      title: ins.plantDetails?.assetName || ins.templateName,
      status: `${ins.passRate}% Pass`,
      missingFields: missing,
      completenessPct,
      ...resolveMeta(ins.id, missing.length),
    });
  }

  // 4. SWMS
  for (const doc of store.swms) {
    const missing: string[] = [];
    if (isBlankOrTbc(doc.principalContractor)) missing.push('Principal Contractor');
    if (isBlankOrTbc(doc.reviewDate)) missing.push('Review Date');
    if (isBlankOrTbc(doc.monitoringAndReviewMethod)) {
      missing.push('Control Monitoring & Review Method (WHS Reg 299(2)(c))');
    }
    if (doc.signOffs.length === 0) missing.push('Worker Consultation Sign-Offs');
    if (doc.steps.length === 0) missing.push('Work Steps & Controls');

    const totalChecks = 5;
    const completenessPct = Math.round(((totalChecks - missing.length) / totalChecks) * 100);
    items.push({
      id: doc.id,
      recordId: doc.id,
      category: 'swms',
      categoryLabel: 'SWMS / SOP',
      siteId: doc.siteId,
      siteName: siteMap.get(doc.siteId)?.name ?? 'Unknown Site',
      referenceCode: doc.referenceCode,
      title: doc.title,
      status: doc.status,
      missingFields: missing,
      completenessPct,
      ...resolveMeta(doc.id, missing.length),
    });
  }

  // 5. SDS
  for (const sds of store.sdsList) {
    const missing: string[] = [];
    if (isBlankOrTbc(sds.storageLocation)) missing.push('Storage Location');
    if (isBlankOrTbc(sds.emergencyPhone)) missing.push('Emergency Phone');
    if (isBlankOrTbc(sds.spillProcedure)) missing.push('Spill Procedure');
    if (isBlankOrTbc(sds.expiryDate) || sds.status === 'Expired') missing.push('Current Expiry Date');
    if (!sds.manufacturerPdfName) {
      missing.push('Official Manufacturer 16-Section SDS PDF (WHS Reg 330)');
    }

    const totalChecks = 5;
    const completenessPct = Math.round(((totalChecks - missing.length) / totalChecks) * 100);
    items.push({
      id: sds.id,
      recordId: sds.id,
      category: 'sds',
      categoryLabel: 'Safety Data Sheet',
      siteId: sds.siteId,
      siteName: siteMap.get(sds.siteId)?.name ?? 'Unknown Site',
      referenceCode: sds.referenceCode,
      title: sds.productName,
      status: sds.status,
      missingFields: missing,
      completenessPct,
      ...resolveMeta(sds.id, missing.length),
    });
  }

  // 6. Worker Sign-Ons
  for (const sig of store.signOns) {
    const missing: string[] = [];
    if (isBlankOrTbc(sig.inductionNumber) || !sig.inductionVerified) {
      missing.push('Verified Induction / White Card #');
    }
    if (isBlankOrTbc(sig.phone)) missing.push('Worker Mobile Phone');
    if (isBlankOrTbc(sig.trade)) missing.push('Trade / Role');

    const totalChecks = 3;
    const completenessPct = Math.round(((totalChecks - missing.length) / totalChecks) * 100);
    items.push({
      id: sig.id,
      recordId: sig.id,
      category: 'signOn',
      categoryLabel: 'Worker Sign-On',
      siteId: sig.siteId,
      siteName: siteMap.get(sig.siteId)?.name ?? 'Unknown Site',
      referenceCode: sig.inductionNumber,
      title: `${sig.workerName} (${sig.company})`,
      status: sig.signedOutAt ? 'Signed Out' : 'On Site',
      missingFields: missing,
      completenessPct,
      ...resolveMeta(sig.id, missing.length),
    });
  }

  // 7. Site Emergency Plans
  for (const site of store.sites) {
    const ep = site.emergencyPlan;
    const missing: string[] = [];
    if (isBlankOrTbc(ep.siteManagerPhone)) missing.push('Site Manager Phone');
    if (isBlankOrTbc(ep.firstAidPhone)) missing.push('First Aid Officer Phone');
    if (isBlankOrTbc(ep.fireWardenPhone)) missing.push('Fire Warden Phone');
    if (isBlankOrTbc(ep.assemblyPoint)) missing.push('Assembly Point');
    if (isBlankOrTbc(ep.nearestHospital)) missing.push('Nearest Hospital');

    const totalChecks = 5;
    const completenessPct = Math.round(((totalChecks - missing.length) / totalChecks) * 100);
    const key = `emg-${site.id}`;
    items.push({
      id: key,
      recordId: site.id,
      category: 'emergencyPlan',
      categoryLabel: 'Emergency Plan',
      siteId: site.id,
      siteName: site.name,
      referenceCode: site.projectCode,
      title: `${site.name} — Emergency Contacts & Evacuation`,
      status: site.status,
      missingFields: missing,
      completenessPct,
      ...resolveMeta(key, missing.length),
    });
  }

  // Sort missing-data items first, then pending review, then verified
  return items.sort((a, b) => {
    if (b.missingFields.length !== a.missingFields.length) {
      return b.missingFields.length - a.missingFields.length;
    }
    return a.siteName.localeCompare(b.siteName);
  });
}
