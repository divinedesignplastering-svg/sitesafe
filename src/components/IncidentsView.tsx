import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Crosshair,
  Download,
  FileJson,
  FileText,
  Image as ImageIcon,
  Mail,
  MapPin,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  AuditEvent,
  CompanyBranding,
  GpsCoordinates,
  IncidentPhoto,
  IncidentReport,
  IncidentSeverity,
  IncidentStatus,
  IncidentType,
  Site,
} from '../types/ohs';
import {
  downloadCsv,
  downloadJson,
  formatBytes,
  formatDateShort,
  formatDateTime,
  generateId,
  getSeverityTextClass,
  processUploadedPhoto,
} from '../utils/ohsHelpers';
import { exportIncidentPdfAsync } from '../utils/pdfLoader';
import { calculateRetentionUntil, getJurisdictionProfile } from '../utils/whsCompliance';
import { DocumentHeaderBanner } from './DocumentHeaderBanner';
import { EmailPdfModal } from './EmailPdfModal';

const INCIDENT_TYPES: IncidentType[] = [
  'Injury / First Aid',
  'Medical Treatment',
  'Near Miss',
  'Property / Plant Damage',
  'Environmental / Spill',
  'Dangerous Occurrence',
];

const SEVERITIES: IncidentSeverity[] = ['Minor', 'Moderate', 'Serious', 'Critical'];

const STATUSES: IncidentStatus[] = [
  'Reported',
  'Under Investigation',
  'Actions Assigned',
  'Closed',
];

interface IncidentsViewProps {
  site: Site;
  branding: CompanyBranding;
  incidents: IncidentReport[];
  selectedIncidentId: string | null;
  onSelectIncident: (id: string | null) => void;
  showCreateModal: boolean;
  onOpenCreateModal: () => void;
  onCloseCreateModal: () => void;
  onCreateIncident: (incident: IncidentReport) => void;
  onUpdateIncident: (incident: IncidentReport) => void;
  onNotify: (message: string) => void;
}

export const IncidentsView: React.FC<IncidentsViewProps> = ({
  site,
  branding,
  incidents,
  selectedIncidentId,
  onSelectIncident,
  showCreateModal,
  onOpenCreateModal,
  onCloseCreateModal,
  onCreateIncident,
  onUpdateIncident,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | IncidentStatus>('All');
  const [typeFilter, setTypeFilter] = useState<'All' | IncidentType>('All');
  const [lightboxPhoto, setLightboxPhoto] = useState<IncidentPhoto | null>(null);
  const [showAuditGuide, setShowAuditGuide] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  // Create Form State
  const todayStr = new Date().toISOString().slice(0, 10);
  const nowTimeStr = new Date().toTimeString().slice(0, 5);

  const jurisdiction = getJurisdictionProfile(site.jurisdiction);

  const [incidentType, setIncidentType] = useState<IncidentType>('Near Miss');
  const [severity, setSeverity] = useState<IncidentSeverity>('Moderate');
  const [notifiable, setNotifiable] = useState(false);
  const [regulatorNotifiedAt, setRegulatorNotifiedAt] = useState('');
  const [regulatorNotifiedBy, setRegulatorNotifiedBy] = useState(site.siteSupervisor);
  const [regulatorRefNumber, setRegulatorRefNumber] = useState('');
  const [sitePreservedConfirmed, setSitePreservedConfirmed] = useState(false);
  const [sitePreservedNotes, setSitePreservedNotes] = useState('');
  const [incidentDate, setIncidentDate] = useState(todayStr);
  const [incidentTime, setIncidentTime] = useState(nowTimeStr);
  const [location, setLocation] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [immediateActions, setImmediateActions] = useState('');
  const [reportedBy, setReportedBy] = useState(site.siteSupervisor);
  const [personsInvolved, setPersonsInvolved] = useState('');
  const [witnesses, setWitnesses] = useState('');
  const [photos, setPhotos] = useState<IncidentPhoto[]>([]);
  const [gps, setGps] = useState<GpsCoordinates | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'tagged' | 'unavailable'>('idle');
  const [gpsMessage, setGpsMessage] = useState('');
  const [manualGpsOpen, setManualGpsOpen] = useState(false);
  const [manualLat, setManualLat] = useState('');
  const [manualLng, setManualLng] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const detailPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const captureGpsLocation = (target: 'create' | 'detail') => {
    if (!navigator.geolocation) {
      setGpsStatus('unavailable');
      setGpsMessage('Geolocation is not supported by this browser. Enter coordinates manually if needed.');
      return;
    }
    setGpsStatus('locating');
    setGpsMessage('Acquiring automated GPS fix...');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const tagged: GpsCoordinates = {
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(position.coords.accuracy),
          capturedAt: new Date().toISOString(),
          source: 'auto-gps',
        };
        if (target === 'create') {
          setGps(tagged);
          setManualLat(String(tagged.latitude));
          setManualLng(String(tagged.longitude));
          setGpsStatus('tagged');
          setGpsMessage(
            `Auto-tagged GPS: ${tagged.latitude}, ${tagged.longitude} (±${tagged.accuracyMeters}m)`
          );
        } else if (selectedIncident) {
          const nowIso = new Date().toISOString();
          onUpdateIncident({
            ...selectedIncident,
            gps: tagged,
            updatedAt: nowIso,
            auditLog: [
              ...selectedIncident.auditLog,
              {
                id: generateId('aud'),
                timestamp: nowIso,
                actor: site.siteSupervisor,
                action: 'GPS Location Tagged',
                details: `Tagged GPS coordinates ${tagged.latitude}, ${tagged.longitude} (±${tagged.accuracyMeters}m).`,
              },
            ],
          });
          onNotify(`Tagged GPS coordinates on ${selectedIncident.referenceCode}.`);
        }
      },
      () => {
        setGpsStatus('unavailable');
        setGpsMessage(
          'Browser location permission blocked or unavailable — use manual GPS entry or site coordinates.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
    );
  };

  // Automatically capture GPS coordinates whenever the Report Incident modal opens
  useEffect(() => {
    if (showCreateModal && !gps) {
      captureGpsLocation('create');
    }
  }, [showCreateModal]);

  // Investigation editing state synced when selecting an incident
  const selectedIncident = incidents.find((i) => i.id === selectedIncidentId) ?? null;
  const [editStatus, setEditStatus] = useState<IncidentStatus>('Reported');
  const [editRootCause, setEditRootCause] = useState('');
  const [editCorrectiveActions, setEditCorrectiveActions] = useState('');
  const [editRegRef, setEditRegRef] = useState('');
  const [editSitePreserved, setEditSitePreserved] = useState(false);

  const openDetail = (inc: IncidentReport) => {
    onSelectIncident(inc.id);
    setEditStatus(inc.status);
    setEditRootCause(inc.rootCause);
    setEditCorrectiveActions(inc.correctiveActions);
    setEditRegRef(inc.notifiableDetails?.referenceNumber ?? '');
    setEditSitePreserved(Boolean(inc.notifiableDetails?.sitePreservedConfirmed));
  };

  // Keep detail form synced if selectedIncidentId came from Overview click
  React.useEffect(() => {
    if (selectedIncident) {
      setEditStatus(selectedIncident.status);
      setEditRootCause(selectedIncident.rootCause);
      setEditCorrectiveActions(selectedIncident.correctiveActions);
      setEditRegRef(selectedIncident.notifiableDetails?.referenceNumber ?? '');
      setEditSitePreserved(Boolean(selectedIncident.notifiableDetails?.sitePreservedConfirmed));
    }
  }, [selectedIncident?.id]);

  const resetCreateForm = () => {
    setIncidentType('Near Miss');
    setSeverity('Moderate');
    setNotifiable(false);
    setRegulatorNotifiedAt('');
    setRegulatorNotifiedBy(site.siteSupervisor);
    setRegulatorRefNumber('');
    setSitePreservedConfirmed(false);
    setSitePreservedNotes('');
    setIncidentDate(new Date().toISOString().slice(0, 10));
    setIncidentTime(new Date().toTimeString().slice(0, 5));
    setLocation('');
    setTitle('');
    setDescription('');
    setImmediateActions('');
    setReportedBy(site.siteSupervisor);
    setPersonsInvolved('');
    setWitnesses('');
    setPhotos([]);
    setGps(null);
    setGpsStatus('idle');
    setGpsMessage('');
    setManualGpsOpen(false);
    setManualLat('');
    setManualLng('');
    setPhotoError(null);
  };

  const handlePhotoFiles = async (fileList: FileList | null, target: 'create' | 'detail') => {
    if (!fileList || fileList.length === 0) return;
    setPhotoError(null);
    const validFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (validFiles.length === 0) {
      setPhotoError('Please upload valid image files (JPG, PNG, or WebP).');
      return;
    }

    const existingCount = target === 'create' ? photos.length : (selectedIncident?.photos.length ?? 0);
    if (existingCount + validFiles.length > 8) {
      setPhotoError('Maximum of 8 photos per incident report.');
      return;
    }

    setIsProcessingPhotos(true);
    try {
      const processed: IncidentPhoto[] = [];
      for (const file of validFiles) {
        const photo = await processUploadedPhoto(file);
        processed.push(photo);
      }

      if (target === 'create') {
        setPhotos((prev) => [...prev, ...processed]);
      } else if (selectedIncident) {
        const nowIso = new Date().toISOString();
        const auditEntry: AuditEvent = {
          id: generateId('aud'),
          timestamp: nowIso,
          actor: site.siteSupervisor,
          action: 'Photo Evidence Attached',
          details: `Added ${processed.length} photo${processed.length > 1 ? 's' : ''} (${processed
            .map((p) => `${p.fileName} [${p.sha256.slice(0, 10)}]`)
            .join(', ')}).`,
        };
        onUpdateIncident({
          ...selectedIncident,
          photos: [...selectedIncident.photos, ...processed],
          updatedAt: nowIso,
          auditLog: [...selectedIncident.auditLog, auditEntry],
        });
        onNotify(`Attached ${processed.length} evidence photo${processed.length > 1 ? 's' : ''} with SHA-256 verification.`);
      }
    } catch {
      setPhotoError('Could not process one or more image files. Please try again.');
    } finally {
      setIsProcessingPhotos(false);
    }
  };

  const handleSubmitIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !location.trim()) return;

    const nowIso = new Date().toISOString();
    const nextNum = incidents.length + 15;
    const referenceCode = `INC-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`;

    const initialAudit: AuditEvent[] = [
      {
        id: generateId('aud'),
        timestamp: nowIso,
        actor: reportedBy.trim() || site.siteSupervisor,
        action: 'Incident Reported',
        details: `${incidentType} (${severity}${notifiable ? ', Regulator Notifiable' : ''}) logged at ${location.trim()}.`,
      },
    ];

    if (photos.length > 0) {
      initialAudit.push({
        id: generateId('aud'),
        timestamp: nowIso,
        actor: reportedBy.trim() || site.siteSupervisor,
        action: 'Photo Evidence Sealed',
        details: `${photos.length} photo attachment${photos.length > 1 ? 's' : ''} hashed with SHA-256 at submission.`,
      });
    }

    if (gps) {
      initialAudit.push({
        id: generateId('aud'),
        timestamp: nowIso,
        actor: reportedBy.trim() || site.siteSupervisor,
        action: 'GPS Coordinates Tagged',
        details: `${gps.source === 'auto-gps' ? 'Automated GPS' : 'Manual GPS'}: ${gps.latitude}, ${gps.longitude}${
          gps.accuracyMeters !== null ? ` (±${gps.accuracyMeters}m)` : ''
        }.`,
      });
    }

    if (notifiable) {
      initialAudit.push({
        id: generateId('aud'),
        timestamp: nowIso,
        actor: reportedBy.trim() || site.siteSupervisor,
        action: 'Statutory Notifiable Workflow Logged',
        details: `${jurisdiction.regulatorName} (${jurisdiction.regulatorHotline}) · Ref: ${
          regulatorRefNumber.trim() || 'Pending'
        } · Site Preservation: ${sitePreservedConfirmed ? 'Confirmed' : 'Pending'} · 5-year retention lock applied.`,
      });
    }

    const newRecord: IncidentReport = {
      id: generateId('inc'),
      siteId: site.id,
      referenceCode,
      incidentType,
      severity,
      status: 'Reported',
      notifiable,
      notifiableDetails: notifiable
        ? {
            regulatorName: jurisdiction.regulatorName,
            regulatorHotline: jurisdiction.regulatorHotline,
            notifiedAt: regulatorNotifiedAt || nowIso.slice(0, 16),
            notifiedBy: regulatorNotifiedBy.trim() || reportedBy.trim() || site.siteSupervisor,
            referenceNumber: regulatorRefNumber.trim(),
            sitePreservedConfirmed,
            sitePreservedNotes: sitePreservedNotes.trim(),
          }
        : undefined,
      retentionLockedUntil: calculateRetentionUntil(5, nowIso),
      incidentDate,
      incidentTime,
      location: location.trim(),
      gps,
      title: title.trim(),
      description: description.trim(),
      immediateActions: immediateActions.trim(),
      reportedBy: reportedBy.trim() || site.siteSupervisor,
      personsInvolved: personsInvolved.trim() || 'Not specified',
      witnesses: witnesses.trim() || 'None listed',
      rootCause: '',
      correctiveActions: '',
      photos,
      createdAt: nowIso,
      updatedAt: nowIso,
      auditLog: initialAudit,
    };

    onCreateIncident(newRecord);
    resetCreateForm();
    onCloseCreateModal();
    openDetail(newRecord);
    onNotify(`Incident ${referenceCode} logged and retention-locked for statutory audit.`);
  };

  const handleSaveInvestigation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIncident) return;
    const nowIso = new Date().toISOString();
    const changes: string[] = [];
    if (editStatus !== selectedIncident.status) {
      changes.push(`Status changed from ${selectedIncident.status} to ${editStatus}`);
    }
    if (editRootCause.trim() !== selectedIncident.rootCause) {
      changes.push('Root cause updated');
    }
    if (editCorrectiveActions.trim() !== selectedIncident.correctiveActions) {
      changes.push('Corrective actions updated');
    }

    if (changes.length === 0) {
      onNotify('No investigation changes to save.');
      return;
    }

    const updated: IncidentReport = {
      ...selectedIncident,
      status: editStatus,
      rootCause: editRootCause.trim(),
      correctiveActions: editCorrectiveActions.trim(),
      updatedAt: nowIso,
      auditLog: [
        ...selectedIncident.auditLog,
        {
          id: generateId('aud'),
          timestamp: nowIso,
          actor: site.siteSupervisor,
          action: editStatus === 'Closed' ? 'Incident Closed' : 'Investigation Updated',
          details: `${changes.join('. ')}.`,
        },
      ],
    };
    onUpdateIncident(updated);
    onNotify(`Audit record updated for ${selectedIncident.referenceCode}.`);
  };

  const handleExportCsv = () => {
    downloadCsv(
      `${site.projectCode.toLowerCase()}-incidents-audit.csv`,
      [
        'Reference',
        'Site',
        'Date',
        'Time',
        'Type',
        'Severity',
        'Notifiable',
        'Status',
        'Location',
        'GPS Latitude',
        'GPS Longitude',
        'GPS Accuracy (m)',
        'Title',
        'Description',
        'Immediate Actions',
        'Reported By',
        'Persons Involved',
        'Root Cause',
        'Corrective Actions',
        'Photo Count',
        'Photo SHA-256 Hashes',
        'Created UTC',
        'Updated UTC',
      ],
      filteredIncidents.map((inc) => [
        inc.referenceCode,
        site.name,
        inc.incidentDate,
        inc.incidentTime,
        inc.incidentType,
        inc.severity,
        inc.notifiable ? 'Yes' : 'No',
        inc.status,
        inc.location,
        inc.gps ? inc.gps.latitude : '',
        inc.gps ? inc.gps.longitude : '',
        inc.gps?.accuracyMeters ?? '',
        inc.title,
        inc.description,
        inc.immediateActions,
        inc.reportedBy,
        inc.personsInvolved,
        inc.rootCause,
        inc.correctiveActions,
        inc.photos.length,
        inc.photos.map((p) => p.sha256).join('; '),
        inc.createdAt,
        inc.updatedAt,
      ])
    );
    onNotify('Exported Incident Register CSV for audit.');
  };

  const handleExportAuditJson = (targetIncidents: IncidentReport[], fileLabel: string) => {
    downloadJson(`${fileLabel}-audit-bundle.json`, {
      exportedAtUtc: new Date().toISOString(),
      site: {
        id: site.id,
        name: site.name,
        projectCode: site.projectCode,
        address: site.address,
        principalContractor: site.principalContractor,
      },
      recordCount: targetIncidents.length,
      records: targetIncidents.map((inc) => ({
        ...inc,
        photos: inc.photos.map((p) => ({
          id: p.id,
          fileName: p.fileName,
          mimeType: p.mimeType,
          sizeBytes: p.sizeBytes,
          caption: p.caption,
          capturedAt: p.capturedAt,
          sha256: p.sha256,
        })),
      })),
    });
    onNotify('Downloaded structured JSON audit package.');
  };

  const filteredIncidents = incidents.filter((inc) => {
    if (statusFilter !== 'All' && inc.status !== statusFilter) return false;
    if (typeFilter !== 'All' && inc.incidentType !== typeFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        inc.referenceCode.toLowerCase().includes(q) ||
        inc.title.toLowerCase().includes(q) ||
        inc.location.toLowerCase().includes(q) ||
        inc.description.toLowerCase().includes(q) ||
        inc.reportedBy.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Incident Reporting & Register</h1>
          <p className="mt-1 text-sm text-slate-600">
            Log workplace injuries, near misses, property damage, and photographic evidence with an immutable audit trail.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={() => setShowAuditGuide((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="h-4 w-4 text-slate-500" />
            {showAuditGuide ? 'Hide Audit Storage Guide' : 'Audit Storage Guide'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-slate-500" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => handleExportAuditJson(filteredIncidents, site.projectCode.toLowerCase())}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
          >
            <FileJson className="h-4 w-4 text-slate-500" />
            Audit JSON
          </button>
          <button
            type="button"
            onClick={onOpenCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Report Incident
          </button>
        </div>
      </div>

      {/* Collapsible Audit Storage Architecture Reference */}
      {showAuditGuide && (
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Recommended Audit Storage Architecture for OHS Incident Records
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                How production incident data and photo evidence should be stored to satisfy WHS / ISO 45001 / OSHA regulatory audits
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAuditGuide(false)}
              className="text-slate-400 hover:text-slate-700 p-1"
              aria-label="Close audit storage guide"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 text-xs text-slate-700">
            <div>
              <p className="font-semibold text-slate-900">1. Append-Only Structured Records</p>
              <p className="mt-1 leading-relaxed text-slate-600">
                Store incident metadata (reference ID, type, UTC date/time, site/location, description, reporter) in an ACID relational database with soft-delete disabled and a separate append-only <span className="font-mono">incident_audit_events</span> table recording every status or field revision.
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">2. WORM Photo Object Storage</p>
              <p className="mt-1 leading-relaxed text-slate-600">
                Store original photos in encrypted cloud object storage (e.g., GCS Bucket Lock / S3 Object Lock) in Write-Once-Read-Many mode. Save each photo’s <span className="font-mono">SHA-256</span> digest, uploader ID, and capture timestamp in the database to prove images were never altered.
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">3. Access Control & Privacy</p>
              <p className="mt-1 leading-relaxed text-slate-600">
                Enforce role-based access (RBAC), TLS 1.3 in transit, and AES-256 / KMS encryption at rest. Partition personally identifiable injury/medical notes from general site safety logs so only authorized WHS officers and auditors can view sensitive worker health records.
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">4. Statutory Retention & Exports</p>
              <p className="mt-1 leading-relaxed text-slate-600">
                Apply legal retention locks (minimum 5 years for general notifiable incidents; 30–40 years for hazardous chemical/silica/asbestos exposures per jurisdiction), backed by automated cross-region backups and one-click CSV/JSON/PDF audit bundles.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center gap-3 justify-between no-print">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search reference, title, location, or description..."
              className="w-full rounded-md border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-600/20"
            />
          </div>
          <select
            aria-label="Filter by incident type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'All' | IncidentType)}
            className="rounded-md border border-slate-200 bg-slate-50 py-2 px-3 text-sm text-slate-700 focus:border-orange-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-600/20"
          >
            <option value="All">All Incident Types</option>
            {INCIDENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        {/* Interactive Status Segmented Control */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['All', ...STATUSES] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === status
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Incident Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredIncidents.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-slate-900">No matching incident reports</p>
            <p className="mt-1 text-xs text-slate-500">
              Adjust your search filters or log a new workplace incident with photographic evidence.
            </p>
            <button
              type="button"
              onClick={onOpenCreateModal}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md"
            >
              <Plus className="h-4 w-4" />
              Report First Incident
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Reference</th>
                  <th className="py-3 px-4">Incident & Description</th>
                  <th className="py-3 px-4 whitespace-nowrap">Type</th>
                  <th className="py-3 px-4 whitespace-nowrap">Date & Location</th>
                  <th className="py-3 px-4 whitespace-nowrap">Severity</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Photos</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredIncidents.map((inc) => (
                  <tr
                    key={inc.id}
                    onClick={() => openDetail(inc)}
                    className={`cursor-pointer transition-colors hover:bg-slate-50 ${
                      selectedIncidentId === inc.id ? 'bg-orange-50/50' : ''
                    }`}
                  >
                    <td className="py-3.5 px-4 font-mono text-xs font-medium text-slate-800 whitespace-nowrap align-top">
                      <div>{inc.referenceCode}</div>
                      {inc.notifiable && (
                        <div className="text-red-700 font-sans font-semibold mt-0.5">Notifiable</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 max-w-sm align-top">
                      <p className="font-medium text-slate-900 line-clamp-1">{inc.title}</p>
                      <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{inc.description}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap align-top">
                      {inc.incidentType}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 align-top">
                      <div className="font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {formatDateShort(inc.incidentDate)} · {inc.incidentTime}
                      </div>
                      <div className="text-slate-500 truncate max-w-[200px] mt-0.5">{inc.location}</div>
                      {inc.gps && (
                        <div className="font-mono text-[11px] text-emerald-700 mt-0.5 whitespace-nowrap tabular-nums">
                          GPS {inc.gps.latitude.toFixed(4)}, {inc.gps.longitude.toFixed(4)}
                        </div>
                      )}
                    </td>
                    <td className={`py-3.5 px-4 text-xs whitespace-nowrap align-top ${getSeverityTextClass(inc.severity)}`}>
                      {inc.severity}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-right text-slate-600 whitespace-nowrap align-top">
                      {inc.photos.length}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-700 whitespace-nowrap align-top">
                      {inc.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* CREATE INCIDENT MODAL */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px] no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-incident-heading"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 id="create-incident-heading" className="text-lg font-semibold text-slate-900">
                  Report Workplace Incident
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Site: {site.name} · Submitted records are timestamped and SHA-256 verified for audit
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseCreateModal}
                aria-label="Close modal"
                className="p-2 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitIncident} className="overflow-y-auto p-6 space-y-5 flex-1">
              {/* Row 1: Type, Severity, Notifiable */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="inc-type" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Incident Type *
                  </label>
                  <select
                    id="inc-type"
                    required
                    value={incidentType}
                    onChange={(e) => setIncidentType(e.target.value as IncidentType)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  >
                    {INCIDENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="inc-severity" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Severity *
                  </label>
                  <select
                    id="inc-severity"
                    required
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  >
                    {SEVERITIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={notifiable}
                      onChange={(e) => setNotifiable(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-orange-700 focus:ring-orange-600"
                    />
                    Regulator Notifiable Incident
                  </label>
                </div>
              </div>

              {/* Statutory Notifiable Incident Workflow (WHS Act ss. 38-39) */}
              {notifiable && (
                <div className="rounded-md border border-red-300 bg-red-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-red-900">
                        Statutory Regulator Notification &amp; Site Preservation ({jurisdiction.code})
                      </p>
                      <p className="text-[11px] text-red-800">
                        {jurisdiction.notifiableCitation}. Retain record for minimum 5 years.
                      </p>
                    </div>
                    <a
                      href={`tel:${jurisdiction.regulatorHotline.replace(/[^\d+]/g, '')}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-red-700 text-white text-xs font-semibold hover:bg-red-800 whitespace-nowrap"
                    >
                      Call {jurisdiction.regulatorName}: {jurisdiction.regulatorHotline}
                    </a>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-red-900 mb-1">
                        Regulator Reference #
                      </label>
                      <input
                        type="text"
                        value={regulatorRefNumber}
                        onChange={(e) => setRegulatorRefNumber(e.target.value)}
                        placeholder="e.g. SW-2026-88412"
                        className="w-full rounded border border-red-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-red-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-red-900 mb-1">
                        Notified Date &amp; Time
                      </label>
                      <input
                        type="datetime-local"
                        value={regulatorNotifiedAt}
                        onChange={(e) => setRegulatorNotifiedAt(e.target.value)}
                        className="w-full rounded border border-red-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-red-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-red-900 mb-1">
                        Notified By
                      </label>
                      <input
                        type="text"
                        value={regulatorNotifiedBy}
                        onChange={(e) => setRegulatorNotifiedBy(e.target.value)}
                        className="w-full rounded border border-red-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-red-600 focus:outline-none"
                      />
                    </div>
                  </div>
                  <label className="flex items-start gap-2.5 text-xs text-red-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={sitePreservedConfirmed}
                      onChange={(e) => setSitePreservedConfirmed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-red-400 text-red-700 focus:ring-red-600"
                    />
                    <span>
                      <strong>Site Preservation Confirmed (s. 39):</strong> The incident scene has been secured and left undisturbed (except to assist injured persons or make the site safe) until an inspector arrives or directs otherwise.
                    </span>
                  </label>
                  <input
                    type="text"
                    value={sitePreservedNotes}
                    onChange={(e) => setSitePreservedNotes(e.target.value)}
                    placeholder="Site preservation / barricade notes (optional)"
                    className="w-full rounded border border-red-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-red-600 focus:outline-none"
                  />
                </div>
              )}

              {/* Row 2: Date, Time, Location */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-3">
                  <label htmlFor="inc-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Incident Date *
                  </label>
                  <input
                    id="inc-date"
                    type="date"
                    required
                    value={incidentDate}
                    onChange={(e) => setIncidentDate(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="inc-time" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Time *
                  </label>
                  <input
                    id="inc-time"
                    type="time"
                    required
                    value={incidentTime}
                    onChange={(e) => setIncidentTime(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>
                <div className="sm:col-span-6">
                  <label htmlFor="inc-location" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Exact Site Location / Zone *
                  </label>
                  <input
                    id="inc-location"
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Level 14 — North Partition Grid B3"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>
              </div>

              {/* Automated GPS Geotagging Panel */}
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Crosshair
                      className={`h-4 w-4 shrink-0 ${
                        gpsStatus === 'tagged'
                          ? 'text-emerald-700'
                          : gpsStatus === 'locating'
                          ? 'text-orange-700 animate-spin'
                          : 'text-slate-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900">
                        Automated Incident GPS Tagging
                      </p>
                      <p className="text-[11px] text-slate-600 font-mono tabular-nums truncate">
                        {gps
                          ? `${gps.latitude}, ${gps.longitude}${
                              gps.accuracyMeters !== null ? ` (±${gps.accuracyMeters}m)` : ''
                            } · ${gps.source === 'auto-gps' ? 'Auto GPS' : 'Manual'}`
                          : gpsMessage || 'Ready to capture device GPS coordinates'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => captureGpsLocation('create')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md whitespace-nowrap"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Refresh GPS
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualGpsOpen((v) => !v)}
                      className="px-2.5 py-1.5 text-xs font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap"
                    >
                      {manualGpsOpen ? 'Hide Manual' : 'Manual Entry'}
                    </button>
                  </div>
                </div>

                {manualGpsOpen && (
                  <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={manualLat}
                      onChange={(e) => setManualLat(e.target.value)}
                      placeholder="Latitude (e.g. -33.86142)"
                      className="w-40 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={manualLng}
                      onChange={(e) => setManualLng(e.target.value)}
                      placeholder="Longitude (e.g. 151.20194)"
                      className="w-40 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const lat = parseFloat(manualLat);
                        const lng = parseFloat(manualLng);
                        if (Number.isNaN(lat) || Number.isNaN(lng)) return;
                        setGps({
                          latitude: Number(lat.toFixed(6)),
                          longitude: Number(lng.toFixed(6)),
                          accuracyMeters: null,
                          capturedAt: new Date().toISOString(),
                          source: 'manual',
                        });
                        setGpsStatus('tagged');
                        setManualGpsOpen(false);
                      }}
                      className="px-3 py-1 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded"
                    >
                      Apply Coordinates
                    </button>
                  </div>
                )}
              </div>

              {/* Row 3: Summary Title */}
              <div>
                <label htmlFor="inc-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Incident Summary Headline *
                </label>
                <input
                  id="inc-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Concise one-line summary of what occurred"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                />
              </div>

              {/* Row 4: Full Description */}
              <div>
                <label htmlFor="inc-description" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Detailed Incident Description *
                </label>
                <textarea
                  id="inc-description"
                  required
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the sequence of events, equipment/materials involved, environmental conditions, and any injury or damage observed..."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                />
              </div>

              {/* Row 5: Immediate Actions */}
              <div>
                <label htmlFor="inc-immediate" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Immediate Containment / First Aid Actions Taken
                </label>
                <textarea
                  id="inc-immediate"
                  rows={2}
                  value={immediateActions}
                  onChange={(e) => setImmediateActions(e.target.value)}
                  placeholder="e.g. Area isolated, first aid administered, faulty equipment tagged out..."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                />
              </div>

              {/* Row 6: People */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="inc-reporter" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Reported By *
                  </label>
                  <input
                    id="inc-reporter"
                    type="text"
                    required
                    value={reportedBy}
                    onChange={(e) => setReportedBy(e.target.value)}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>
                <div>
                  <label htmlFor="inc-involved" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Persons Involved
                  </label>
                  <input
                    id="inc-involved"
                    type="text"
                    value={personsInvolved}
                    onChange={(e) => setPersonsInvolved(e.target.value)}
                    placeholder="Names & trades"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>
                <div>
                  <label htmlFor="inc-witnesses" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Witnesses
                  </label>
                  <input
                    id="inc-witnesses"
                    type="text"
                    value={witnesses}
                    onChange={(e) => setWitnesses(e.target.value)}
                    placeholder="Witness names"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>
              </div>

              {/* Row 7: Photo Evidence Upload */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Photographic Evidence Attachments ({photos.length}/8)
                  </label>
                  <span className="text-xs text-slate-500">
                    Auto-hashed with SHA-256 on upload
                  </span>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    void handlePhotoFiles(e.dataTransfer.files, 'create');
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border border-dashed rounded-lg p-5 text-center cursor-pointer transition-colors ${
                    isDragging
                      ? 'border-orange-600 bg-orange-50'
                      : 'border-slate-300 bg-slate-50 hover:border-slate-400 hover:bg-slate-100/70'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      void handlePhotoFiles(e.target.files, 'create');
                      e.target.value = '';
                    }}
                  />
                  <Upload className="h-5 w-5 text-slate-500 mx-auto" />
                  <p className="mt-2 text-sm font-medium text-slate-800">
                    {isProcessingPhotos
                      ? 'Processing & hashing photos...'
                      : 'Click to upload photos or drag and drop'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    JPG, PNG, WebP · Scene overview, equipment condition, signage, or containment barriers
                  </p>
                </div>

                {photoError && (
                  <p className="mt-2 text-xs font-medium text-red-700">{photoError}</p>
                )}

                {photos.length > 0 && (
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {photos.map((photo) => (
                      <div
                        key={photo.id}
                        className="flex gap-3 p-2.5 border border-slate-200 rounded-md bg-white items-start"
                      >
                        <button
                          type="button"
                          onClick={() => setLightboxPhoto(photo)}
                          className="relative h-16 w-16 rounded overflow-hidden border border-slate-200 shrink-0 group"
                        >
                          <img
                            src={photo.dataUrl}
                            alt={photo.caption || photo.fileName}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <ZoomIn className="h-4 w-4 text-white" />
                          </span>
                        </button>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-medium text-slate-800 truncate">{photo.fileName}</p>
                            <button
                              type="button"
                              onClick={() => setPhotos((prev) => prev.filter((p) => p.id !== photo.id))}
                              aria-label={`Remove ${photo.fileName}`}
                              className="text-slate-400 hover:text-red-700 p-0.5 shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={photo.caption}
                            onChange={(e) =>
                              setPhotos((prev) =>
                                prev.map((p) =>
                                  p.id === photo.id ? { ...p, caption: e.target.value } : p
                                )
                              )
                            }
                            placeholder="Add photo caption (optional)"
                            className="w-full rounded border border-slate-200 px-2 py-1 text-xs text-slate-700 focus:border-orange-600 focus:outline-none"
                          />
                          <p className="text-[11px] font-mono text-slate-500 truncate">
                            {formatBytes(photo.sizeBytes)} · SHA-256 {photo.sha256.slice(0, 12)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer Actions */}
              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    resetCreateForm();
                    onCloseCreateModal();
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isProcessingPhotos}
                  className="px-5 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 disabled:opacity-50 rounded-md"
                >
                  Submit Incident Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INCIDENT DETAIL & AUDIT TRAIL DRAWER */}
      {selectedIncident && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="incident-detail-title"
        >
          <div
            className="flex-1 no-print"
            onClick={() => onSelectIncident(null)}
            aria-hidden="true"
          />
          <div className="w-full max-w-2xl bg-white h-full border-l border-slate-200 shadow-xl flex flex-col overflow-hidden">
            {/* Drawer Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-900">
                    {selectedIncident.referenceCode}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedIncident.incidentType}</span>
                  <span aria-hidden="true">·</span>
                  <span className={getSeverityTextClass(selectedIncident.severity)}>
                    {selectedIncident.severity}
                  </span>
                  {selectedIncident.notifiable && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-red-700 font-semibold">Regulator Notifiable</span>
                    </>
                  )}
                </div>
                <h2 id="incident-detail-title" className="mt-1 text-lg font-semibold text-slate-900">
                  {selectedIncident.title}
                </h2>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 no-print">
                <button
                  type="button"
                  onClick={async () => {
                    const file = await exportIncidentPdfAsync(selectedIncident, site, branding);
                    onNotify(`Downloaded branded PDF: ${file}`);
                  }}
                  title="Download Branded Incident PDF"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => setEmailModalOpen(true)}
                  title="Email Incident PDF"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Email
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  title="Print Formal Incident Report"
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                >
                  <Printer className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleExportAuditJson(
                      [selectedIncident],
                      selectedIncident.referenceCode.toLowerCase()
                    )
                  }
                  title="Export Single Incident Audit JSON"
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                >
                  <FileJson className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectIncident(null)}
                  aria-label="Close incident detail"
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Drawer Scroll Body */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
              <DocumentHeaderBanner
                branding={branding}
                documentLabel="OHS INCIDENT & AUDIT REPORT"
                referenceCode={selectedIncident.referenceCode}
              />
              {/* Core Facts */}
              <div className="p-6 space-y-4">
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <dt className="text-slate-500">Incident Date & Time</dt>
                    <dd className="mt-1 font-mono font-medium text-slate-900 tabular-nums">
                      {formatDateShort(selectedIncident.incidentDate)} at {selectedIncident.incidentTime}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Location on Site</dt>
                    <dd className="mt-1 font-medium text-slate-900">{selectedIncident.location}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-slate-500">GPS Coordinates</dt>
                    <dd className="mt-1 flex flex-wrap items-center justify-between gap-2">
                      {selectedIncident.gps ? (
                        <span className="inline-flex items-center gap-1.5 font-mono text-emerald-700 font-medium tabular-nums">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          {selectedIncident.gps.latitude}, {selectedIncident.gps.longitude}
                          {selectedIncident.gps.accuracyMeters !== null
                            ? ` (±${selectedIncident.gps.accuracyMeters}m)`
                            : ''}{' '}
                          · {selectedIncident.gps.source === 'auto-gps' ? 'Auto-GPS' : 'Manual'}
                        </span>
                      ) : (
                        <span className="text-slate-500">No GPS coordinates tagged yet</span>
                      )}
                      <button
                        type="button"
                        onClick={() => captureGpsLocation('detail')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-orange-700 hover:text-orange-800 no-print"
                      >
                        <Crosshair className="h-3.5 w-3.5" />
                        {selectedIncident.gps ? 'Update GPS Tag' : 'Auto-Tag GPS Now'}
                      </button>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Reported By</dt>
                    <dd className="mt-1 font-medium text-slate-900">{selectedIncident.reportedBy}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Persons Involved / Witnesses</dt>
                    <dd className="mt-1 text-slate-800">
                      {selectedIncident.personsInvolved}
                      {selectedIncident.witnesses ? ` · Witnesses: ${selectedIncident.witnesses}` : ''}
                    </dd>
                  </div>
                </dl>

                {selectedIncident.notifiable && (
                  <div className="p-4 rounded-md border border-red-300 bg-red-50/70 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-red-900">
                        Notifiable Incident — {selectedIncident.notifiableDetails?.regulatorName || jurisdiction.regulatorName} ({selectedIncident.notifiableDetails?.regulatorHotline || jurisdiction.regulatorHotline})
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-red-800">
                        5-Year Retention Lock: {selectedIncident.retentionLockedUntil || calculateRetentionUntil(5, selectedIncident.createdAt)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div>
                        <label className="block text-[11px] font-medium text-red-900 mb-1">
                          Regulator Reference #
                        </label>
                        <input
                          type="text"
                          value={editRegRef}
                          onChange={(e) => setEditRegRef(e.target.value)}
                          placeholder="Enter regulator reference #"
                          className="w-full rounded border border-red-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900"
                        />
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-red-950 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editSitePreserved}
                            onChange={(e) => setEditSitePreserved(e.target.checked)}
                            className="h-4 w-4 rounded border-red-400 text-red-700"
                          />
                          Scene Preserved (s. 39 Confirmed)
                        </label>
                      </div>
                    </div>
                    <div className="flex justify-end no-print">
                      <button
                        type="button"
                        onClick={() => {
                          const nowIso = new Date().toISOString();
                          onUpdateIncident({
                            ...selectedIncident,
                            retentionLockedUntil:
                              selectedIncident.retentionLockedUntil ||
                              calculateRetentionUntil(5, selectedIncident.createdAt),
                            notifiableDetails: {
                              regulatorName:
                                selectedIncident.notifiableDetails?.regulatorName ||
                                jurisdiction.regulatorName,
                              regulatorHotline:
                                selectedIncident.notifiableDetails?.regulatorHotline ||
                                jurisdiction.regulatorHotline,
                              notifiedAt:
                                selectedIncident.notifiableDetails?.notifiedAt ||
                                nowIso.slice(0, 16),
                              notifiedBy:
                                selectedIncident.notifiableDetails?.notifiedBy ||
                                site.siteSupervisor,
                              referenceNumber: editRegRef.trim(),
                              sitePreservedConfirmed: editSitePreserved,
                              sitePreservedNotes:
                                selectedIncident.notifiableDetails?.sitePreservedNotes || '',
                            },
                            updatedAt: nowIso,
                            auditLog: [
                              ...selectedIncident.auditLog,
                              {
                                id: generateId('aud'),
                                timestamp: nowIso,
                                actor: site.siteSupervisor,
                                action: 'Statutory Notification Updated',
                                details: `Ref: ${editRegRef.trim() || 'Pending'} · Site Preservation: ${
                                  editSitePreserved ? 'Confirmed' : 'Pending'
                                }.`,
                              },
                            ],
                          });
                          onNotify(`Saved statutory regulator details for ${selectedIncident.referenceCode}.`);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded"
                      >
                        Save Statutory Details
                      </button>
                    </div>
                  </div>
                )}

                <div className="pt-2">
                  <h3 className="text-xs font-semibold text-slate-700">Incident Description</h3>
                  <p className="mt-1.5 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                    {selectedIncident.description}
                  </p>
                </div>

                {selectedIncident.immediateActions && (
                  <div className="pt-2">
                    <h3 className="text-xs font-semibold text-slate-700">Immediate Containment / First Aid Actions</h3>
                    <p className="mt-1.5 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                      {selectedIncident.immediateActions}
                    </p>
                  </div>
                )}
              </div>

              {/* Photo Evidence Section */}
              <div className="p-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Photographic Evidence ({selectedIncident.photos.length})
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Each attachment stores capture timestamp and SHA-256 integrity hash
                    </p>
                  </div>
                  <div className="no-print">
                    <input
                      ref={detailPhotoInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        void handlePhotoFiles(e.target.files, 'detail');
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => detailPhotoInputRef.current?.click()}
                      disabled={isProcessingPhotos}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Attach Photo
                    </button>
                  </div>
                </div>

                {selectedIncident.photos.length === 0 ? (
                  <div className="mt-3 p-4 border border-dashed border-slate-200 rounded-md text-xs text-slate-500 flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-slate-400 shrink-0" />
                    No photographic evidence attached yet. Click “Attach Photo” to append verified site photos.
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {selectedIncident.photos.map((photo) => (
                      <div
                        key={photo.id}
                        className="border border-slate-200 rounded-md overflow-hidden bg-slate-50 print-break-inside-avoid"
                      >
                        <button
                          type="button"
                          onClick={() => setLightboxPhoto(photo)}
                          className="relative block w-full aspect-video overflow-hidden bg-slate-200 group"
                        >
                          <img
                            src={photo.dataUrl}
                            alt={photo.caption || photo.fileName}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute bottom-2 right-2 bg-slate-900/75 text-white px-2 py-1 rounded text-[11px] inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity no-print">
                            <ZoomIn className="h-3 w-3" />
                            Inspect
                          </span>
                        </button>
                        <div className="p-3 bg-white space-y-1">
                          <p className="text-xs font-medium text-slate-900">
                            {photo.caption || photo.fileName}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500">
                            {formatDateTime(photo.capturedAt)} · {formatBytes(photo.sizeBytes)}
                          </p>
                          <p className="text-[11px] font-mono text-slate-400 truncate" title={photo.sha256}>
                            SHA-256: {photo.sha256}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Investigation & Corrective Actions */}
              <form onSubmit={handleSaveInvestigation} className="p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-slate-900">Investigation & Corrective Actions</h3>
                  <select
                    aria-label="Incident workflow status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as IncidentStatus)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20 no-print"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="edit-root-cause" className="block text-xs font-medium text-slate-700 mb-1">
                    Root Cause Findings
                  </label>
                  <textarea
                    id="edit-root-cause"
                    rows={3}
                    value={editRootCause}
                    onChange={(e) => setEditRootCause(e.target.value)}
                    placeholder="Document contributing factors and systemic root causes..."
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>

                <div>
                  <label htmlFor="edit-corrective" className="block text-xs font-medium text-slate-700 mb-1">
                    Corrective & Preventative Actions
                  </label>
                  <textarea
                    id="edit-corrective"
                    rows={3}
                    value={editCorrectiveActions}
                    onChange={(e) => setEditCorrectiveActions(e.target.value)}
                    placeholder="List assigned corrective controls, owner, and verification target..."
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>

                <div className="flex justify-end no-print">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Save Investigation Update
                  </button>
                </div>
              </form>

              {/* Immutable Audit Trail */}
              <div className="p-6 bg-slate-50/70">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-slate-500" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Append-Only Audit Trail ({selectedIncident.auditLog.length} events)
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chronological record of submission, photo hashing, and investigation changes
                </p>
                <ol className="mt-4 space-y-3">
                  {selectedIncident.auditLog.map((ev) => (
                    <li
                      key={ev.id}
                      className="text-xs bg-white border border-slate-200 rounded-md p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{ev.action}</span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {formatDateTime(ev.timestamp)}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-700">{ev.details}</p>
                      <p className="mt-1 text-slate-500">Actor: {ev.actor}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PHOTO LIGHTBOX */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/90 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="max-w-4xl w-full bg-white rounded-lg overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {lightboxPhoto.caption || lightboxPhoto.fileName}
                </p>
                <p className="text-xs font-mono text-slate-500 truncate">
                  {formatDateTime(lightboxPhoto.capturedAt)} · {formatBytes(lightboxPhoto.sizeBytes)} · SHA-256 {lightboxPhoto.sha256.slice(0, 16)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Close photo preview"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-slate-950 flex items-center justify-center max-h-[75vh] overflow-hidden">
              <img
                src={lightboxPhoto.dataUrl}
                alt={lightboxPhoto.caption || lightboxPhoto.fileName}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {selectedIncident && (
        <EmailPdfModal
          open={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          documentTitle={selectedIncident.title}
          referenceCode={selectedIncident.referenceCode}
          defaultSubject={`OHS Incident Report — ${selectedIncident.referenceCode}: ${selectedIncident.title}`}
          defaultBody={`Hi,\n\nPlease find attached the OHS Incident & Audit Report (${selectedIncident.referenceCode}) for ${site.name}.\n\nIncident Type: ${selectedIncident.incidentType}\nSeverity: ${selectedIncident.severity}\nDate & Time: ${formatDateShort(selectedIncident.incidentDate)} at ${selectedIncident.incidentTime}\nLocation: ${selectedIncident.location}\nStatus: ${selectedIncident.status}\n\nRegards,\n${branding.safetyContact}\n${branding.companyName}`}
          onGeneratePdf={() => exportIncidentPdfAsync(selectedIncident, site, branding)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
