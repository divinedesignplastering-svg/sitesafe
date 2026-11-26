export type NavSection =
  | 'overview'
  | 'incidents'
  | 'hazards'
  | 'inspections'
  | 'toolbox'
  | 'actions'
  | 'swms'
  | 'sds'
  | 'inductions'
  | 'register'
  | 'hr-audit'
  | 'branding'
  | 'billing';

export type PlanTierId = 'trial' | 'starter' | 'contractor' | 'builder';
export type BillingCycle = 'monthly' | 'annual';
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled';

export interface WorkspaceSubscription {
  planTier: PlanTierId;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  maxActiveSites: number;
  maxTeamMembers: number;
  trialEndsAt: string; // ISO date
  currentPeriodEnd: string; // ISO date
  stripeCustomerId?: string | null;
}

export interface WorkspaceInvite {
  id: string;
  workspaceId: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: 'pending' | 'accepted' | 'revoked';
  invitedBy: string;
  createdAt: string;
  expiresAt: string;
}

export interface ServerCapabilities {
  stripeConfigured: boolean;
  emailConfigured: boolean;
  storageMode: 'firestore' | 'cloud-storage';
}

export type ThemeMode = 'standard' | 'outdoor' | 'dark';

export type AustralianJurisdiction = 'NSW' | 'VIC' | 'QLD' | 'WA' | 'SA' | 'TAS' | 'ACT' | 'NT';

export type UserRole = 'hr_auditor' | 'supervisor';

export type HrAuditStatus = 'Pending Review' | 'Missing Data' | 'Verified';

export interface HrRecordAuditMeta {
  hrAuditStatus: HrAuditStatus;
  hrAuditNotes: string;
  hrReviewedBy: string;
  hrReviewedAt: string;
  updatedBy: string;
  updatedByRole: UserRole;
}

export interface HrAuditLogEntry {
  id: string;
  recordId: string;
  recordType: string;
  recordRef: string;
  siteName: string;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  fieldsUpdated: string;
  notes: string;
  timestamp: string;
}

export interface WorkspaceMemberInfo {
  userId: string;
  email: string;
  displayName: string;
  role: UserRole;
  addedAt: string;
}

export interface GpsCoordinates {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  capturedAt: string;
  source: 'auto-gps' | 'manual';
}

export type HeaderDesignStyle = 'banded' | 'minimal' | 'split';

export interface CompanyBranding {
  companyName: string;
  tradingAs: string;
  abnOrLicense: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  safetyContact: string;
  logoDataUrl: string | null;
  accentColor: string; // hex e.g. #C2410C
  headerStyle: HeaderDesignStyle;
  footerNote: string;
}

export type IncidentType =
  | 'Injury / First Aid'
  | 'Medical Treatment'
  | 'Near Miss'
  | 'Property / Plant Damage'
  | 'Environmental / Spill'
  | 'Dangerous Occurrence';

export type IncidentSeverity = 'Minor' | 'Moderate' | 'Serious' | 'Critical';

export type IncidentStatus =
  | 'Reported'
  | 'Under Investigation'
  | 'Actions Assigned'
  | 'Closed';

export interface IncidentPhoto {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  caption: string;
  capturedAt: string;
  sha256: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  details: string;
}

export interface NotifiableIncidentDetails {
  regulatorName: string;
  regulatorHotline: string;
  notifiedAt: string;
  notifiedBy: string;
  referenceNumber: string;
  sitePreservedConfirmed: boolean;
  sitePreservedNotes: string;
}

export interface IncidentReport {
  id: string;
  siteId: string;
  referenceCode: string;
  incidentType: IncidentType;
  severity: IncidentSeverity;
  status: IncidentStatus;
  notifiable: boolean;
  notifiableDetails?: NotifiableIncidentDetails;
  retentionLockedUntil?: string; // Statutory 5-year retention date (YYYY-MM-DD)
  incidentDate: string; // YYYY-MM-DD
  incidentTime: string; // HH:mm
  location: string;
  gps?: GpsCoordinates | null;
  title: string;
  description: string;
  immediateActions: string;
  reportedBy: string;
  personsInvolved: string;
  witnesses: string;
  rootCause: string;
  correctiveActions: string;
  photos: IncidentPhoto[];
  createdAt: string;
  updatedAt: string;
  auditLog: AuditEvent[];
}

export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Extreme';

export type HazardStatus = 'Open' | 'In Progress' | 'Controlled' | 'Closed';

export type ControlHierarchy =
  | 'Elimination'
  | 'Substitution'
  | 'Isolation'
  | 'Engineering Controls'
  | 'Administrative Controls'
  | 'PPE';

export interface HazardItem {
  id: string;
  siteId: string;
  referenceCode: string;
  title: string;
  category: string;
  location: string;
  description: string;
  likelihood: number; // 1-5
  consequence: number; // 1-5
  controlType: ControlHierarchy;
  controlMeasure: string;
  assignedTo: string;
  dueDate: string;
  status: HazardStatus;
  reportedBy: string;
  createdAt: string;
  updatedAt: string;
}

export type ChecklistResult = 'Pass' | 'Fail' | 'N/A' | 'Unchecked';

export type AssessmentCategory = 'site' | 'plant';

export type PlantVerdict = 'Fit for Use' | 'Conditional — Minor Defects' | 'Tagged Out of Service';

export interface InspectionItem {
  id: string;
  prompt: string;
  category: string;
  result: ChecklistResult;
  notes: string;
  linkedHazardId?: string;
}

export interface InspectionTemplate {
  id: string;
  name: string;
  assessmentType: AssessmentCategory;
  sector?: string;
  frequency: string;
  description: string;
  isCustom?: boolean;
  items: Array<{ id: string; prompt: string; category: string }>;
}

export interface ChecklistDraft {
  id: string;
  siteId: string;
  templateId: string;
  templateName: string;
  assessmentType: AssessmentCategory;
  inspector: string;
  area: string;
  plantDetails?: PlantDetails;
  items: InspectionItem[];
  overallNotes: string;
  signatureDataUrl?: string | null;
  savedAt: string;
}

export interface PlantDetails {
  assetName: string;
  makeModel: string;
  serialOrRego: string;
  serviceDueDate: string;
  operatorLicence: string;
  verdict: PlantVerdict;
}

export interface InspectionRecord {
  id: string;
  siteId: string;
  referenceCode: string;
  templateId: string;
  templateName: string;
  assessmentType: AssessmentCategory;
  inspector: string;
  inspectionDate: string;
  area: string;
  plantDetails?: PlantDetails;
  items: InspectionItem[];
  overallNotes: string;
  passRate: number;
  failedCount: number;
  signatureDataUrl?: string | null;
  completedAt: string;
}

export interface SwmsStep {
  id: string;
  stepNumber: number;
  task: string;
  hazards: string;
  initialLikelihood: number;
  initialConsequence: number;
  controls: string;
  residualLikelihood: number;
  residualConsequence: number;
  responsibleRole: string;
}

export interface SwmsSignOff {
  id: string;
  workerName: string;
  role: string;
  licenseOrCard: string;
  signatureDataUrl?: string | null;
  signedAt: string;
  documentVersion?: string;
  bindingHash?: string; // Electronic Transactions Act 1999 version+timestamp hash
}

export interface SwmsRevisionEntry {
  version: string;
  updatedAt: string;
  updatedBy: string;
  summary: string;
}

export interface SwmsDocument {
  id: string;
  siteId: string;
  referenceCode: string;
  version?: string; // e.g. "1.0", "1.1"
  title: string;
  trade: string;
  principalContractor: string;
  legislationRef: string;
  monitoringAndReviewMethod?: string; // Mandatory under WHS Reg 299(2)(c)
  highRiskActivities: string[];
  requiredPpe: string[];
  preparedBy: string;
  reviewDate: string;
  status: 'Active' | 'Under Review' | 'Archived';
  archivedAt?: string | null;
  retentionLockedUntil?: string; // Minimum 2-year retention lock
  revisionHistory?: SwmsRevisionEntry[];
  steps: SwmsStep[];
  signOffs: SwmsSignOff[];
  updatedAt: string;
}

export interface SwmsTemplate {
  id: string;
  name: string;
  trade: string;
  sector?: string;
  summary: string;
  highRiskActivities: string[];
  requiredPpe: string[];
  legislationRef: string;
  steps: Omit<SwmsStep, 'id'>[];
}

export type SdsSignalWord = 'Danger' | 'Warning' | 'Non-Hazardous';

export interface SdsDocument {
  id: string;
  siteId: string;
  referenceCode: string;
  productName: string;
  manufacturer: string;
  supplierPhone: string;
  emergencyPhone: string;
  unNumber: string;
  dgClass: string;
  signalWord: SdsSignalWord;
  hazardStatements: string[];
  storageLocation: string;
  maxQuantity: string;
  issueDate: string;
  expiryDate: string;
  requiredPpe: string[];
  firstAidEye: string;
  firstAidSkin: string;
  firstAidInhalation: string;
  firstAidIngestion: string;
  spillProcedure: string;
  fireProcedure: string;
  handlingStorage: string;
  disposalNotes: string;
  manufacturerPdfName?: string | null;
  manufacturerPdfDataUrl?: string | null;
  manufacturerPdfUploadedAt?: string | null;
  archivedAt?: string | null;
  status: 'Current' | 'Review Soon' | 'Expired' | 'Archived';
  updatedAt: string;
}

export interface SdsTemplate {
  id: string;
  name: string;
  category: string;
  sector?: string;
  summary: string;
  defaults: Omit<SdsDocument, 'id' | 'siteId' | 'referenceCode' | 'updatedAt' | 'status'>;
}

export interface WorkerSignOn {
  id: string;
  siteId: string;
  workerName: string;
  company: string;
  trade: string;
  inductionNumber: string;
  phone: string;
  signedInAt: string;
  signedOutAt: string | null;
  inductionVerified: boolean;
  privacyConsentAccepted?: boolean;
  privacyConsentAt?: string;
}

export type InductionBriefingCategory =
  | 'Site Hazards'
  | 'Emergency Procedures'
  | 'PPE & Permits'
  | 'WHS Obligations';

export interface InductionBriefingItem {
  id: string;
  category: InductionBriefingCategory;
  title: string;
  details: string;
  acknowledged: boolean;
}

export type WorkerCredentialType =
  | 'White Card'
  | 'High-Risk Work Licence'
  | 'Working at Heights'
  | 'EWP / Forklift'
  | 'First Aid'
  | 'Trade Licence'
  | 'Other Accreditation';

export interface WorkerCredentialPhoto {
  id: string;
  type: WorkerCredentialType;
  cardNumber: string;
  expiryDate: string;
  imageDataUrl: string | null;
  uploadedAt: string;
}

export interface SiteInductionRecord {
  id: string;
  siteId: string;
  inductionNumber: string;
  workerName: string;
  company: string;
  trade: string;
  phone: string;
  email: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  licenceOrWhiteCard: string;
  inductedBy: string;
  briefingItems: InductionBriefingItem[];
  declarationAccepted: boolean;
  privacyConsentAccepted?: boolean;
  privacyConsentAt?: string;
  signatureDataUrl: string | null;
  signatureBindingHash?: string;
  workerPhotoDataUrl?: string | null;
  credentials?: WorkerCredentialPhoto[];
  completedAt: string;
  expiresAt: string;
  status: 'Valid' | 'Expired';
}

export interface EmergencyPlan {
  assemblyPoint: string;
  siteAddress: string;
  firstAidOfficer: string;
  firstAidPhone: string;
  fireWarden: string;
  fireWardenPhone: string;
  siteManager: string;
  siteManagerPhone: string;
  nearestHospital: string;
  hospitalAddress: string;
  emergencyNumber: string;
  regulatorHotline: string;
  evacuationNotes: string;
}

export interface Site {
  id: string;
  name: string;
  projectCode: string;
  address: string;
  jurisdiction?: AustralianJurisdiction;
  principalContractor: string;
  siteSupervisor: string;
  status: 'Active' | 'Mobilising' | 'Handover';
  emergencyPlan: EmergencyPlan;
}

export type FloorPlanMarkerType = 'hazard' | 'exit' | 'first-aid';

export interface FloorPlanMarker {
  id: string;
  siteId: string;
  type: FloorPlanMarkerType;
  x: number; // 0-100 percentage
  y: number; // 0-100 percentage
  label: string;
  notes: string;
  createdAt: string;
}

export interface ToolboxAttendee {
  id: string;
  workerName: string;
  company: string;
  trade: string;
  signatureDataUrl: string | null;
  signedAt: string;
}

export interface ToolboxTalkRecord {
  id: string;
  siteId: string;
  referenceCode: string;
  topic: string;
  category: string;
  presenter: string;
  meetingDate: string; // YYYY-MM-DD
  meetingTime: string; // HH:mm
  location: string;
  keyPoints: string[];
  actionItems: string;
  attendees: ToolboxAttendee[];
  createdAt: string;
}

export type CorrectiveActionPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type CorrectiveActionStatus = 'Open' | 'In Progress' | 'Escalated' | 'Verified Closed';

export interface CorrectiveActionItem {
  id: string;
  siteId: string;
  referenceCode: string;
  title: string;
  sourceType: 'Incident' | 'Hazard' | 'Checklist' | 'HR Audit' | 'Toolbox Talk';
  sourceRef: string;
  description: string;
  assignedTo: string;
  escalationOwner: string;
  dueDate: string; // YYYY-MM-DD
  priority: CorrectiveActionPriority;
  status: CorrectiveActionStatus;
  escalatedAt?: string | null;
  closedAt?: string | null;
  verificationNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OhsStore {
  branding: CompanyBranding;
  sites: Site[];
  activeSiteId: string;
  customTemplates: InspectionTemplate[];
  checklistDrafts: ChecklistDraft[];
  incidents: IncidentReport[];
  hazards: HazardItem[];
  inspections: InspectionRecord[];
  toolboxTalks: ToolboxTalkRecord[];
  correctiveActions: CorrectiveActionItem[];
  swms: SwmsDocument[];
  sdsList: SdsDocument[];
  inductions: SiteInductionRecord[];
  signOns: WorkerSignOn[];
  floorPlanMarkers: FloorPlanMarker[];
  floorPlanImages: Record<string, string>;
  hrAuditMeta: Record<string, HrRecordAuditMeta>;
  hrAuditLogs: HrAuditLogEntry[];
  subscription?: WorkspaceSubscription;
  onboardingCompleted?: boolean;
}
