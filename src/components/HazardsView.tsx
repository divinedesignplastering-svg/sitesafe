import React, { useState } from 'react';
import { Download, FileText, Plus, Search, X } from 'lucide-react';
import {
  CompanyBranding,
  ControlHierarchy,
  HazardItem,
  HazardStatus,
  Site,
} from '../types/ohs';
import {
  CONSEQUENCE_LABELS,
  LIKELIHOOD_LABELS,
  calculateRiskScore,
  downloadCsv,
  formatDateShort,
  generateId,
  getRiskLevel,
  getRiskMatrixCellClass,
  getRiskTextClass,
} from '../utils/ohsHelpers';
import { exportSiteEmergencyAndHazardReportPdfAsync } from '../utils/pdfLoader';

const HAZARD_CATEGORIES = [
  'Working at Heights / Falls',
  'Hazardous Substances & Dust',
  'Electrical Safety',
  'Manual Handling / Ergonomics',
  'Falling Objects',
  'Plant & Mobile Equipment',
  'Housekeeping / Slips & Trips',
  'Fire & Hot Works',
];

const CONTROL_HIERARCHY: ControlHierarchy[] = [
  'Elimination',
  'Substitution',
  'Isolation',
  'Engineering Controls',
  'Administrative Controls',
  'PPE',
];

const HAZARD_STATUSES: HazardStatus[] = ['Open', 'In Progress', 'Controlled', 'Closed'];

interface HazardsViewProps {
  site: Site;
  branding: CompanyBranding;
  hazards: HazardItem[];
  selectedHazardId: string | null;
  onSelectHazard: (id: string | null) => void;
  showCreateModal: boolean;
  onOpenCreateModal: () => void;
  onCloseCreateModal: () => void;
  onCreateHazard: (hazard: HazardItem) => void;
  onUpdateHazard: (hazard: HazardItem) => void;
  onNotify: (message: string) => void;
}

export const HazardsView: React.FC<HazardsViewProps> = ({
  site,
  branding,
  hazards,
  selectedHazardId,
  onSelectHazard,
  showCreateModal,
  onOpenCreateModal,
  onCloseCreateModal,
  onCreateHazard,
  onUpdateHazard,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | HazardStatus>('All');

  // Create form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(HAZARD_CATEGORIES[0]);
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [likelihood, setLikelihood] = useState(3);
  const [consequence, setConsequence] = useState(3);
  const [controlType, setControlType] = useState<ControlHierarchy>('Engineering Controls');
  const [controlMeasure, setControlMeasure] = useState('');
  const [assignedTo, setAssignedTo] = useState(site.siteSupervisor);
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));

  const selectedHazard = hazards.find((h) => h.id === selectedHazardId) ?? null;

  const currentScore = calculateRiskScore(likelihood, consequence);
  const currentLevel = getRiskLevel(currentScore);

  const filteredHazards = hazards
    .filter((h) => {
      if (statusFilter !== 'All' && h.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          h.referenceCode.toLowerCase().includes(q) ||
          h.title.toLowerCase().includes(q) ||
          h.location.toLowerCase().includes(q) ||
          h.category.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort(
      (a, b) =>
        calculateRiskScore(b.likelihood, b.consequence) -
        calculateRiskScore(a.likelihood, a.consequence)
    );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !location.trim() || !controlMeasure.trim()) return;
    const nowIso = new Date().toISOString();
    const ref = `HAZ-${new Date().getFullYear()}-${String(hazards.length + 42).padStart(3, '0')}`;
    const newHazard: HazardItem = {
      id: generateId('haz'),
      siteId: site.id,
      referenceCode: ref,
      title: title.trim(),
      category,
      location: location.trim(),
      description: description.trim(),
      likelihood,
      consequence,
      controlType,
      controlMeasure: controlMeasure.trim(),
      assignedTo: assignedTo.trim() || site.siteSupervisor,
      dueDate,
      status: 'Open',
      reportedBy: site.siteSupervisor,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onCreateHazard(newHazard);
    setTitle('');
    setLocation('');
    setDescription('');
    setControlMeasure('');
    setLikelihood(3);
    setConsequence(3);
    onCloseCreateModal();
    onNotify(`Hazard ${ref} added to register (${currentLevel} Risk).`);
  };

  const handleExport = () => {
    downloadCsv(
      `${site.projectCode.toLowerCase()}-hazard-register.csv`,
      [
        'Reference',
        'Title',
        'Category',
        'Location',
        'Risk Score',
        'Risk Level',
        'Control Hierarchy',
        'Control Measure',
        'Assigned To',
        'Due Date',
        'Status',
      ],
      filteredHazards.map((h) => {
        const s = calculateRiskScore(h.likelihood, h.consequence);
        return [
          h.referenceCode,
          h.title,
          h.category,
          h.location,
          s,
          getRiskLevel(s),
          h.controlType,
          h.controlMeasure,
          h.assignedTo,
          h.dueDate,
          h.status,
        ];
      })
    );
    onNotify('Exported Hazard Register CSV.');
  };

  const handleExportEmergencyHazardPdf = async () => {
    try {
      const filename = await exportSiteEmergencyAndHazardReportPdfAsync(site, hazards, branding);
      onNotify(`Downloaded Emergency Plan & Active Hazard Summary PDF (${filename}).`);
    } catch {
      onNotify('Could not generate Emergency Plan & Hazard PDF. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Hazard & Risk Register</h1>
          <p className="mt-1 text-sm text-slate-600">
            Evaluate site hazards using the 5×5 Risk Matrix and enforce Hierarchy of Controls actions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportEmergencyHazardPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
          >
            <FileText className="h-4 w-4 text-orange-400" />
            Emergency &amp; Hazards PDF
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-slate-500" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onOpenCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Log Hazard
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hazard title, zone, or category..."
            className="w-full rounded-md border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-600/20"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['All', ...HAZARD_STATUSES] as const).map((status) => (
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

      {/* Hazard Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredHazards.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-slate-900">No hazards match the current filters</p>
            <p className="mt-1 text-xs text-slate-500">
              Log a new site hazard to assign risk controls and track due dates.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Ref</th>
                  <th className="py-3 px-4">Hazard & Location</th>
                  <th className="py-3 px-4 whitespace-nowrap">Risk Rating</th>
                  <th className="py-3 px-4 whitespace-nowrap">Control Hierarchy</th>
                  <th className="py-3 px-4 whitespace-nowrap">Owner & Due</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredHazards.map((h) => {
                  const score = calculateRiskScore(h.likelihood, h.consequence);
                  const level = getRiskLevel(score);
                  return (
                    <tr
                      key={h.id}
                      onClick={() => onSelectHazard(h.id)}
                      className={`cursor-pointer hover:bg-slate-50 transition-colors ${
                        selectedHazardId === h.id ? 'bg-orange-50/50' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4 font-mono text-xs font-medium text-slate-800 whitespace-nowrap align-top">
                        {h.referenceCode}
                      </td>
                      <td className="py-3.5 px-4 max-w-sm align-top">
                        <p className="font-medium text-slate-900">{h.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {h.location} · {h.category}
                        </p>
                      </td>
                      <td className={`py-3.5 px-4 text-xs whitespace-nowrap align-top tabular-nums ${getRiskTextClass(level)}`}>
                        {level} ({score}/25)
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap align-top">
                        {h.controlType}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap align-top">
                        <div className="text-slate-900 font-medium">{h.assignedTo}</div>
                        <div className="font-mono text-slate-500 mt-0.5">{formatDateShort(h.dueDate)}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-700 whitespace-nowrap align-top">
                        {h.status}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Create Hazard Modal with Interactive 5x5 Risk Matrix */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Log Site Hazard</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select likelihood and consequence on the 5×5 matrix to determine required control priority
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseCreateModal}
                className="p-2 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 flex-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Hazard Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Unsecured ladder at stair void"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Category *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  >
                    {HAZARD_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Site Location / Zone *
                  </label>
                  <input
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Level 14 — West Lift Core"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Hierarchy of Control *
                  </label>
                  <select
                    value={controlType}
                    onChange={(e) => setControlType(e.target.value as ControlHierarchy)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  >
                    {CONTROL_HIERARCHY.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Interactive 5x5 Risk Matrix */}
              <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-semibold text-slate-800">
                    Interactive 5×5 Risk Assessment Matrix
                  </span>
                  <span className={`text-xs font-mono tabular-nums ${getRiskTextClass(currentLevel)}`}>
                    Selected: {currentLevel} Risk ({currentScore}/25) · {LIKELIHOOD_LABELS[likelihood]} × {CONSEQUENCE_LABELS[consequence]}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-separate border-spacing-1 text-center text-xs">
                    <thead>
                      <tr className="text-[11px] text-slate-500">
                        <th className="text-left font-medium pr-2">Likelihood \ Consequence</th>
                        {[1, 2, 3, 4, 5].map((c) => (
                          <th key={c} className="font-medium py-1">
                            {c}. {CONSEQUENCE_LABELS[c]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[5, 4, 3, 2, 1].map((l) => (
                        <tr key={l}>
                          <td className="text-left text-[11px] font-medium text-slate-600 pr-2 whitespace-nowrap">
                            {l}. {LIKELIHOOD_LABELS[l]}
                          </td>
                          {[1, 2, 3, 4, 5].map((c) => {
                            const score = l * c;
                            const isSelected = likelihood === l && consequence === c;
                            return (
                              <td key={c}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLikelihood(l);
                                    setConsequence(c);
                                  }}
                                  className={`w-full py-2 rounded border font-mono text-xs tabular-nums transition-all ${getRiskMatrixCellClass(
                                    score,
                                    isSelected
                                  )}`}
                                >
                                  {score}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Hazard Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the unsafe condition or activity observed..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Required Control Measure *
                </label>
                <textarea
                  rows={2}
                  required
                  value={controlMeasure}
                  onChange={(e) => setControlMeasure(e.target.value)}
                  placeholder="Specify exact action needed to eliminate or isolate the hazard..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Assigned Action Owner *
                  </label>
                  <input
                    type="text"
                    required
                    value={assignedTo}
                    onChange={(e) => setAssignedTo(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Target Closeout Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={onCloseCreateModal}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md"
                >
                  Save Hazard
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Hazard Detail Drawer */}
      {selectedHazard && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]" role="dialog" aria-modal="true">
          <div className="flex-1" onClick={() => onSelectHazard(null)} aria-hidden="true" />
          <div className="w-full max-w-xl bg-white h-full border-l border-slate-200 shadow-xl flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-900">{selectedHazard.referenceCode}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedHazard.category}</span>
                </div>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">{selectedHazard.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => onSelectHazard(null)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-md"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-5 flex-1">
              {(() => {
                const score = calculateRiskScore(selectedHazard.likelihood, selectedHazard.consequence);
                const level = getRiskLevel(score);
                return (
                  <dl className="grid grid-cols-2 gap-4 text-xs pb-4 border-b border-slate-200">
                    <div>
                      <dt className="text-slate-500">Risk Rating</dt>
                      <dd className={`mt-1 font-mono tabular-nums ${getRiskTextClass(level)}`}>
                        {level} ({score}/25) · L{selectedHazard.likelihood} × C{selectedHazard.consequence}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Location</dt>
                      <dd className="mt-1 font-medium text-slate-900">{selectedHazard.location}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Assigned To</dt>
                      <dd className="mt-1 font-medium text-slate-900">{selectedHazard.assignedTo}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Due Date</dt>
                      <dd className="mt-1 font-mono text-slate-900">{formatDateShort(selectedHazard.dueDate)}</dd>
                    </div>
                  </dl>
                );
              })()}

              <div>
                <h3 className="text-xs font-semibold text-slate-700">Hazard Details</h3>
                <p className="mt-1 text-sm text-slate-800 leading-relaxed">
                  {selectedHazard.description || 'No additional description recorded.'}
                </p>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-700">
                  Control Measure ({selectedHazard.controlType})
                </h3>
                <p className="mt-1 text-sm text-slate-800 leading-relaxed">
                  {selectedHazard.controlMeasure}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-200">
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Update Control Status
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {HAZARD_STATUSES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        onUpdateHazard({
                          ...selectedHazard,
                          status: st,
                          updatedAt: new Date().toISOString(),
                        });
                        onNotify(`Hazard ${selectedHazard.referenceCode} marked ${st}.`);
                      }}
                      className={`py-2 px-3 rounded-md text-xs font-medium border transition-colors ${
                        selectedHazard.status === st
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
