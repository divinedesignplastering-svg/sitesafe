import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  Clock,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Palette,
  PhoneCall,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import {
  AustralianJurisdiction,
  CompanyBranding,
  FloorPlanMarker,
  HazardItem,
  IncidentReport,
  InspectionRecord,
  NavSection,
  SdsDocument,
  Site,
  SwmsDocument,
  WorkerSignOn,
} from '../types/ohs';
import {
  calculateRiskScore,
  downloadCsv,
  formatDateShort,
  getRiskLevel,
  getRiskTextClass,
  getSeverityTextClass,
} from '../utils/ohsHelpers';
import { CredentialExpiryAlert } from '../utils/expiryHelpers';
import { exportSiteEmergencyAndHazardReportPdfAsync } from '../utils/pdfLoader';
import {
  AUSTRALIAN_JURISDICTIONS,
  JURISDICTION_CODES,
  getJurisdictionProfile,
} from '../utils/whsCompliance';
import { SafetyStatsCharts } from './SafetyStatsCharts';
import { SiteFloorPlan } from './SiteFloorPlan';

interface OverviewViewProps {
  site: Site;
  branding: CompanyBranding;
  incidents: IncidentReport[];
  hazards: HazardItem[];
  inspections: InspectionRecord[];
  swms: SwmsDocument[];
  sdsList: SdsDocument[];
  signOns: WorkerSignOn[];
  expiryAlerts: CredentialExpiryAlert[];
  floorPlanMarkers: FloorPlanMarker[];
  floorPlanImageUrl: string | null;
  onAddFloorPlanMarker: (marker: FloorPlanMarker) => void;
  onUpdateFloorPlanMarker: (marker: FloorPlanMarker) => void;
  onDeleteFloorPlanMarker: (markerId: string) => void;
  onSetFloorPlanImage: (siteId: string, dataUrl: string | null) => void;
  onNavigate: (section: NavSection) => void;
  onOpenNewIncident: () => void;
  onOpenNewHazard: () => void;
  onSelectIncident: (incidentId: string) => void;
  onSelectHazard: (hazardId: string) => void;
  onChangeJurisdiction?: (siteId: string, jurisdiction: AustralianJurisdiction) => void;
  onNotify: (message: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  site,
  branding,
  incidents,
  hazards,
  inspections,
  swms,
  sdsList,
  signOns,
  expiryAlerts,
  floorPlanMarkers,
  floorPlanImageUrl,
  onAddFloorPlanMarker,
  onUpdateFloorPlanMarker,
  onDeleteFloorPlanMarker,
  onSetFloorPlanImage,
  onNavigate,
  onOpenNewIncident,
  onOpenNewHazard,
  onSelectIncident,
  onSelectHazard,
  onChangeJurisdiction,
  onNotify,
}) => {
  const jurisdictionProfile = getJurisdictionProfile(site.jurisdiction);
  const expiredAlerts = expiryAlerts.filter((a) => a.status === 'expired');
  const expiringSoonAlerts = expiryAlerts.filter((a) => a.status === 'expiring-soon');
  const openIncidents = incidents.filter((i) => i.status !== 'Closed');
  const openHazards = hazards.filter((h) => h.status !== 'Closed');
  const highExtremeHazards = openHazards.filter(
    (h) => calculateRiskScore(h.likelihood, h.consequence) >= 10
  );
  const workersOnSite = signOns.filter((s) => s.signedOutAt === null);
  const latestInspection = inspections[0];
  const activeSwmsCount = swms.filter((s) => s.status === 'Active').length;
  const plantPreStartsCount = inspections.filter((i) => i.assessmentType === 'plant').length;

  const handleExportCombinedCsv = () => {
    const headers = [
      'Record Type',
      'Reference',
      'Site',
      'Project Code',
      'Date / Target Due',
      'Title',
      'Type / Category',
      'Location',
      'Severity / Risk Level',
      'Risk Score',
      'Status',
      'Owner / Reported By',
      'Details / Control Measure',
    ];

    const incidentRows = incidents.map((inc) => [
      'Incident',
      inc.referenceCode,
      site.name,
      site.projectCode,
      `${inc.incidentDate} ${inc.incidentTime}`,
      inc.title,
      inc.incidentType,
      inc.location,
      inc.severity,
      inc.notifiable ? 'Notifiable' : '—',
      inc.status,
      inc.reportedBy,
      inc.description,
    ]);

    const hazardRows = hazards.map((haz) => {
      const score = calculateRiskScore(haz.likelihood, haz.consequence);
      return [
        'Hazard',
        haz.referenceCode,
        site.name,
        site.projectCode,
        haz.dueDate,
        haz.title,
        haz.category,
        haz.location,
        getRiskLevel(score),
        `${score}/25`,
        haz.status,
        haz.assignedTo,
        `${haz.controlType}: ${haz.controlMeasure}`,
      ];
    });

    const filename = `${site.projectCode.toLowerCase()}-incidents-hazards-report.csv`;
    downloadCsv(filename, headers, [...incidentRows, ...hazardRows]);
    onNotify(
      `Exported ${incidents.length} incidents and ${hazards.length} hazards to ${filename}.`
    );
  };

  const handleExportEmergencyHazardPdf = async () => {
    try {
      const filename = await exportSiteEmergencyAndHazardReportPdfAsync(site, hazards, branding, {
        workersOnSiteCount: workersOnSite.length,
      });
      onNotify(`Downloaded Emergency Plan & Active Hazard Summary PDF (${filename}).`);
    } catch {
      onNotify('Could not generate Emergency Plan & Hazard PDF. Please try again.');
    }
  };

  return (
    <div className="space-y-8">
      {/* Site Context Summary & Export Action */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {branding.companyName} · {site.projectCode}
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-slate-900">{site.name}</h1>
          <p className="mt-1 text-sm text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{site.address}</span>
            <span aria-hidden="true">·</span>
            <span>Supervisor: {site.siteSupervisor}</span>
            <span aria-hidden="true">·</span>
            <span>Principal Contractor: {site.principalContractor}</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            WHS Jurisdiction:{' '}
            <span className="font-medium text-slate-700">
              {jurisdictionProfile.code} ({jurisdictionProfile.regulatorName})
            </span>{' '}
            · {jurisdictionProfile.primaryLegislation}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onChangeJurisdiction && (
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md">
              <span className="text-slate-500">State/Territory:</span>
              <select
                aria-label="Site Australian State or Territory Jurisdiction"
                value={jurisdictionProfile.code}
                onChange={(e) =>
                  onChangeJurisdiction(site.id, e.target.value as AustralianJurisdiction)
                }
                className="bg-transparent font-mono font-semibold text-slate-900 focus:outline-none cursor-pointer"
              >
                {JURISDICTION_CODES.map((code) => (
                  <option key={code} value={code}>
                    {code} — {AUSTRALIAN_JURISDICTIONS[code].regulatorName}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            onClick={handleExportEmergencyHazardPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md transition-colors whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" />
            Emergency &amp; Hazards PDF
          </button>
          <button
            type="button"
            onClick={handleExportCombinedCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export to CSV
          </button>
          <button
            type="button"
            onClick={() => onNavigate('branding')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
          >
            <Palette className="h-3.5 w-3.5 text-slate-500" />
            {branding.logoDataUrl ? 'Business Branding' : 'Add Logo & Info'}
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <section
        aria-label="Key safety metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
      >
        <div className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">SWMS & Safety Data Sheets</span>
            <button
              type="button"
              onClick={() => onNavigate('swms')}
              className="text-xs font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap"
            >
              Open
            </button>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900">
              {activeSwmsCount}
            </span>
            <span className="text-xs text-slate-500">
              SWMS · <span className="font-mono tabular-nums">{sdsList.length}</span> Site SDS
            </span>
          </div>
        </div>

        <div className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Site & Plant Pre-Starts</span>
            <button
              type="button"
              onClick={() => onNavigate('inspections')}
              className="text-xs font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap"
            >
              Start New
            </button>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900">
              {latestInspection ? `${latestInspection.passRate}%` : '—'}
            </span>
            <span className="text-xs text-slate-500 truncate">
              {inspections.length} logged ({plantPreStartsCount} plant)
            </span>
          </div>
        </div>

        <div className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Open Incidents & Hazards</span>
            <button
              type="button"
              onClick={() => onNavigate('incidents')}
              className="text-xs font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap"
            >
              Register
            </button>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900">
              {openIncidents.length + openHazards.length}
            </span>
            <span
              className={`text-xs ${
                highExtremeHazards.length > 0 ? 'text-red-700 font-medium' : 'text-slate-500'
              }`}
            >
              {openIncidents.length} incidents · {highExtremeHazards.length} high risk
            </span>
          </div>
        </div>

        <div className="p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Personnel Signed On</span>
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="text-xs font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap"
            >
              Muster Roll
            </button>
          </div>
          <div className="mt-3 flex items-baseline gap-2.5">
            <span className="font-mono text-3xl font-semibold tabular-nums text-slate-900">
              {workersOnSite.length}
            </span>
            <span className="text-xs text-slate-500">Verified on site today</span>
          </div>
        </div>
      </section>

      {/* Automated White Card & Trade Licence Expiry Dashboard Widget */}
      <section
        aria-label="Upcoming renewals and licence expiry alerts"
        className="bg-white border border-slate-200 rounded-lg overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CreditCard className="h-4 w-4 text-orange-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Upcoming Renewals — White Cards &amp; Trade Licences
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Automated daily compliance check flagging expired credentials (Red) and renewals due within 30 days (Yellow) across all sites.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-red-300 bg-red-50 text-xs font-semibold text-red-700 font-mono tabular-nums">
              <AlertTriangle className="h-3.5 w-3.5" />
              {expiredAlerts.length} Expired
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-amber-300 bg-amber-50 text-xs font-semibold text-amber-800 font-mono tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              {expiringSoonAlerts.length} Due &le;30d
            </span>
            <button
              type="button"
              onClick={() => onNavigate('inductions')}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
            >
              Manage Credentials
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {expiryAlerts.length === 0 ? (
          <div className="px-5 py-6 text-center text-xs text-emerald-700 font-medium">
            All recorded White Cards, high-risk licences, and trade accreditations are current with more than 30 days remaining.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {expiryAlerts.slice(0, 6).map((alert) => {
              const isExpired = alert.status === 'expired';
              return (
                <div
                  key={alert.id}
                  className={`px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    isExpired ? 'bg-red-50/70' : 'bg-amber-50/70'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                      <span
                        className={`font-semibold ${
                          isExpired ? 'text-red-800' : 'text-amber-900'
                        }`}
                      >
                        {alert.workerName}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-medium text-slate-800">{alert.credentialType}</span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-slate-600">{alert.cardNumber}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-600 truncate">
                      {alert.company} ({alert.trade}) · {alert.siteName}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div
                        className={`text-xs font-semibold tabular-nums ${
                          isExpired ? 'text-red-700' : 'text-amber-800'
                        }`}
                      >
                        {alert.label}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Exp {alert.expiryDate}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('inductions')}
                      className={`px-2.5 py-1 text-xs font-medium rounded border whitespace-nowrap ${
                        isExpired
                          ? 'bg-red-700 text-white border-red-700 hover:bg-red-800'
                          : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
                      }`}
                    >
                      Review
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Summary Statistics Charts: Incident Trends & Open Hazards Count */}
      <SafetyStatsCharts incidents={incidents} hazards={hazards} />

      {/* Interactive Site Safety Floor Plan */}
      <SiteFloorPlan
        site={site}
        markers={floorPlanMarkers}
        backgroundImageUrl={floorPlanImageUrl}
        onAddMarker={onAddFloorPlanMarker}
        onUpdateMarker={onUpdateFloorPlanMarker}
        onDeleteMarker={onDeleteFloorPlanMarker}
        onSetBackgroundImage={onSetFloorPlanImage}
        onNotify={onNotify}
      />

      {/* Main Operational Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column */}
        <div className="xl:col-span-8 space-y-6">
          {/* Document Suite Quick Access */}
          <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
            <div className="px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                Compliance Documents & Printable PDF Packs
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Templates with full editing, digital sign-off, business branding, and email-ready PDF export
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <button
                type="button"
                onClick={() => onNavigate('swms')}
                className="p-5 text-left hover:bg-slate-50 transition-colors flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between">
                  <FileSpreadsheet className="h-4 w-4 text-orange-700" />
                  <span className="font-mono text-xs text-slate-500 tabular-nums">{swms.length} active</span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">SWMS Builder</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Templates, step editor, digital signatures & branded PDF
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('sds')}
                className="p-5 text-left hover:bg-slate-50 transition-colors flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between">
                  <FlaskConical className="h-4 w-4 text-orange-700" />
                  <span className="font-mono text-xs text-slate-500 tabular-nums">{sdsList.length} sheets</span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">Site Safety Data Sheets</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    GHS chemical templates, first-aid & spill PDF sheets
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('inspections')}
                className="p-5 text-left hover:bg-slate-50 transition-colors flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between">
                  <ClipboardCheck className="h-4 w-4 text-orange-700" />
                  <span className="font-mono text-xs text-slate-500 tabular-nums">{inspections.length} logs</span>
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">Site & Plant Pre-Starts</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Editable site & machinery checklists with PDF & email
                  </p>
                </div>
              </button>
            </div>
          </section>

          {/* Recent Incidents */}
          <section className="bg-white border border-slate-200 rounded-lg">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Recent Incident Reports</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Logged injuries, near misses, photo evidence & immutable audit trails
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenNewIncident}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Report Incident
              </button>
            </div>

            {incidents.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-900">No incidents recorded for this site</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {incidents.slice(0, 3).map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => {
                      onNavigate('incidents');
                      onSelectIncident(inc.id);
                    }}
                    className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-mono text-slate-700 font-medium">{inc.referenceCode}</span>
                        <span aria-hidden="true">·</span>
                        <span>{inc.incidentType}</span>
                        <span aria-hidden="true">·</span>
                        <span className={getSeverityTextClass(inc.severity)}>{inc.severity}</span>
                        {inc.photos.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {inc.photos.length} {inc.photos.length === 1 ? 'photo' : 'photos'}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 text-sm font-medium text-slate-900 truncate">{inc.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500 truncate">
                        {formatDateShort(inc.incidentDate)} at {inc.incidentTime} · {inc.location}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-medium text-slate-700 whitespace-nowrap">
                        {inc.status}
                      </span>
                      <ArrowRight className="h-4 w-4 text-slate-400" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Priority Hazards */}
          <section className="bg-white border border-slate-200 rounded-lg">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Active Site Hazards</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sorted by 5×5 risk rating requiring control verification
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenNewHazard}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Log Hazard
              </button>
            </div>

            {openHazards.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-900">No open hazards on this site</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {[...openHazards]
                  .sort(
                    (a, b) =>
                      calculateRiskScore(b.likelihood, b.consequence) -
                      calculateRiskScore(a.likelihood, a.consequence)
                  )
                  .slice(0, 3)
                  .map((haz) => {
                    const score = calculateRiskScore(haz.likelihood, haz.consequence);
                    const level = getRiskLevel(score);
                    return (
                      <button
                        key={haz.id}
                        type="button"
                        onClick={() => {
                          onNavigate('hazards');
                          onSelectHazard(haz.id);
                        }}
                        className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                            <span className="font-mono text-slate-700 font-medium">{haz.referenceCode}</span>
                            <span aria-hidden="true">·</span>
                            <span className={`${getRiskTextClass(level)} tabular-nums`}>
                              {level} Risk ({score}/25)
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{haz.controlType}</span>
                          </div>
                          <p className="mt-1 text-sm font-medium text-slate-900 truncate">{haz.title}</p>
                          <p className="mt-0.5 text-xs text-slate-500 truncate">
                            {haz.location} · Assigned to {haz.assignedTo} · Due {formatDateShort(haz.dueDate)}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs font-medium text-slate-700 whitespace-nowrap">
                            {haz.status}
                          </span>
                          <ArrowRight className="h-4 w-4 text-slate-400" />
                        </div>
                      </button>
                    );
                  })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column */}
        <div className="xl:col-span-4 space-y-6">
          {/* Emergency Quick Reference with Direct Dial Links */}
          <section className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">Emergency Quick Reference</h2>
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="text-xs font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap"
              >
                Full Plan
              </button>
            </div>
            <dl className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Emergency Services</dt>
                <dd className="text-right">
                  <a
                    href="tel:000"
                    className="inline-flex items-center gap-1 font-mono font-semibold text-red-700 hover:underline"
                  >
                    <PhoneCall className="h-3 w-3" />
                    {site.emergencyPlan.emergencyNumber}
                  </a>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Site Manager</dt>
                <dd className="text-slate-900 font-medium text-right">
                  {site.emergencyPlan.siteManager} ·{' '}
                  <a
                    href={`tel:${site.emergencyPlan.siteManagerPhone.replace(/[^\d+]/g, '')}`}
                    className="font-mono text-orange-700 hover:underline"
                  >
                    {site.emergencyPlan.siteManagerPhone}
                  </a>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">First Aid Officer</dt>
                <dd className="text-slate-900 font-medium text-right">
                  {site.emergencyPlan.firstAidOfficer} ·{' '}
                  <a
                    href={`tel:${site.emergencyPlan.firstAidPhone.replace(/[^\d+]/g, '')}`}
                    className="font-mono text-orange-700 hover:underline"
                  >
                    {site.emergencyPlan.firstAidPhone}
                  </a>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Fire Warden</dt>
                <dd className="text-slate-900 font-medium text-right">
                  {site.emergencyPlan.fireWarden} ·{' '}
                  <a
                    href={`tel:${site.emergencyPlan.fireWardenPhone.replace(/[^\d+]/g, '')}`}
                    className="font-mono text-orange-700 hover:underline"
                  >
                    {site.emergencyPlan.fireWardenPhone}
                  </a>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">WHS Regulator ({jurisdictionProfile.code})</dt>
                <dd className="text-slate-900 font-medium text-right">
                  {jurisdictionProfile.regulatorName} ·{' '}
                  <a
                    href={`tel:${jurisdictionProfile.regulatorHotline.replace(/[^\d+]/g, '')}`}
                    className="font-mono text-orange-700 hover:underline"
                  >
                    {jurisdictionProfile.regulatorHotline}
                  </a>
                </dd>
              </div>
              <div className="pt-1">
                <dt className="text-slate-500">Assembly Point</dt>
                <dd className="mt-0.5 text-slate-900 font-medium">
                  {site.emergencyPlan.assemblyPoint}
                </dd>
              </div>
            </dl>
            <div className="mt-4 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={handleExportEmergencyHazardPdf}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
              >
                <FileText className="h-3.5 w-3.5 text-orange-700" />
                Download Emergency &amp; Hazard PDF
              </button>
            </div>
          </section>

          {/* PDF & Branding Readiness */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-orange-700" />
              <h2 className="text-sm font-semibold text-slate-900">PDF & Email Readiness</h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Every SWMS, Safety Data Sheet, Pre-Start Assessment, and Incident Report uses your active business letterhead ({branding.companyName}) when printed or exported to PDF.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('branding')}
              className="text-xs font-medium text-orange-700 hover:text-orange-800"
            >
              Customise Logo & PDF Design →
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
