import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Edit3,
  FileSpreadsheet,
  Mail,
  Plus,
  Printer,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { SWMS_TEMPLATES } from '../data/seedData';
import { CompanyBranding, Site, SwmsDocument, SwmsStep, SwmsTemplate } from '../types/ohs';
import {
  calculateRiskScore,
  formatDateShort,
  formatDateTime,
  generateId,
  getRiskLevel,
  getRiskTextClass,
} from '../utils/ohsHelpers';
import { exportSwmsPdfAsync } from '../utils/pdfLoader';
import {
  bumpSwmsVersion,
  calculateRetentionUntil,
  computeSignatureBindingHash,
  getJurisdictionProfile,
} from '../utils/whsCompliance';
import { DocumentHeaderBanner } from './DocumentHeaderBanner';
import { EmailPdfModal } from './EmailPdfModal';
import { SignaturePad } from './SignaturePad';

interface SwmsViewProps {
  site: Site;
  branding: CompanyBranding;
  swmsList: SwmsDocument[];
  onCreateSwms: (doc: SwmsDocument) => void;
  onUpdateSwms: (doc: SwmsDocument) => void;
  onDeleteSwms: (id: string) => void;
  onNotify: (message: string) => void;
}

export const SwmsView: React.FC<SwmsViewProps> = ({
  site,
  branding,
  swmsList,
  onCreateSwms,
  onUpdateSwms,
  onDeleteSwms,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(swmsList[0]?.id ?? null);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState<SwmsDocument | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  // Worker Sign-Off state
  const [workerName, setWorkerName] = useState('');
  const [workerRole, setWorkerRole] = useState('');
  const [workerCard, setWorkerCard] = useState('');
  const [workerSignature, setWorkerSignature] = useState<string | null>(null);
  const [showSigPad, setShowSigPad] = useState(false);
  const [revisionSummary, setRevisionSummary] = useState('');

  const jurisdiction = getJurisdictionProfile(site.jurisdiction);
  const selectedDoc = swmsList.find((d) => d.id === selectedId) ?? swmsList[0] ?? null;

  const createFromTemplate = (tpl?: SwmsTemplate) => {
    const nowIso = new Date().toISOString();
    const ref = `SWMS-${new Date().getFullYear()}-${String(swmsList.length + 10).padStart(3, '0')}`;
    const nextReview = new Date();
    nextReview.setMonth(nextReview.getMonth() + 6);

    const defaultMonitoring =
      'Site supervisor verifies all control measures during daily pre-start checks and active task observations. SWMS must be reviewed immediately if site conditions change, controls fail, or an incident/near miss occurs, with affected workers re-consulted and re-signed.';

    const newDoc: SwmsDocument = tpl
      ? {
          id: generateId('swms'),
          siteId: site.id,
          referenceCode: ref,
          version: '1.0',
          title: tpl.name,
          trade: tpl.trade,
          principalContractor: site.principalContractor,
          legislationRef: `${jurisdiction.swmsRegulation} · ${tpl.legislationRef}`,
          monitoringAndReviewMethod: defaultMonitoring,
          highRiskActivities: [...tpl.highRiskActivities],
          requiredPpe: [...tpl.requiredPpe],
          preparedBy: site.siteSupervisor,
          reviewDate: nextReview.toISOString().slice(0, 10),
          status: 'Active',
          retentionLockedUntil: calculateRetentionUntil(2, nowIso),
          revisionHistory: [
            {
              version: '1.0',
              updatedAt: nowIso,
              updatedBy: site.siteSupervisor,
              summary: `Initial SWMS created from template (${jurisdiction.code})`,
            },
          ],
          steps: tpl.steps.map((s) => ({ ...s, id: generateId('st') })),
          signOffs: [],
          updatedAt: nowIso,
        }
      : {
          id: generateId('swms'),
          siteId: site.id,
          referenceCode: ref,
          version: '1.0',
          title: 'Custom High-Risk Construction Work SWMS',
          trade: 'General Construction Trade',
          principalContractor: site.principalContractor,
          legislationRef: jurisdiction.swmsRegulation,
          monitoringAndReviewMethod: defaultMonitoring,
          highRiskActivities: ['Risk of a person falling more than 2 metres'],
          requiredPpe: ['Hard Hat', 'Safety Glasses', 'Hi-Vis Vest', 'Steel-Cap Boots'],
          preparedBy: site.siteSupervisor,
          reviewDate: nextReview.toISOString().slice(0, 10),
          status: 'Active',
          retentionLockedUntil: calculateRetentionUntil(2, nowIso),
          revisionHistory: [
            {
              version: '1.0',
              updatedAt: nowIso,
              updatedBy: site.siteSupervisor,
              summary: `Initial custom SWMS drafted (${jurisdiction.code})`,
            },
          ],
          steps: [
            {
              id: generateId('st'),
              stepNumber: 1,
              task: 'Site pre-start inspection & work zone isolation',
              hazards: 'Unauthorised entry, trips, overhead services',
              initialLikelihood: 3,
              initialConsequence: 4,
              controls: 'Conduct pre-start check, barricade zone with signage, verify worker inductions.',
              residualLikelihood: 1,
              residualConsequence: 3,
              responsibleRole: 'Site Supervisor',
            },
          ],
          signOffs: [],
          updatedAt: nowIso,
        };

    onCreateSwms(newDoc);
    setSelectedId(newDoc.id);
    setEditingDoc(newDoc);
    setShowTemplateModal(false);
    onNotify(`Created ${ref} v1.0 (${jurisdiction.code}) — edit any step or control below.`);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;
    const nowIso = new Date().toISOString();
    const nextVersion = bumpSwmsVersion(editingDoc.version);
    const normalizedSteps = editingDoc.steps.map((s, idx) => ({
      ...s,
      stepNumber: idx + 1,
    }));
    const updated: SwmsDocument = {
      ...editingDoc,
      version: nextVersion,
      steps: normalizedSteps,
      retentionLockedUntil:
        editingDoc.retentionLockedUntil || calculateRetentionUntil(2, nowIso),
      revisionHistory: [
        {
          version: nextVersion,
          updatedAt: nowIso,
          updatedBy: editingDoc.preparedBy || site.siteSupervisor,
          summary: revisionSummary.trim() || 'Updated work steps, controls, or statutory scope',
        },
        ...(editingDoc.revisionHistory ?? []),
      ],
      updatedAt: nowIso,
    };
    onUpdateSwms(updated);
    setEditingDoc(null);
    setRevisionSummary('');
    onNotify(
      `Saved ${updated.referenceCode} as v${nextVersion}. Workers signed on earlier revisions should re-sign under WHS Reg 302.`
    );
  };

  const updateEditStep = (stepId: string, patch: Partial<SwmsStep>) => {
    if (!editingDoc) return;
    setEditingDoc({
      ...editingDoc,
      steps: editingDoc.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
    });
  };

  const addEditStep = () => {
    if (!editingDoc) return;
    const nextStep: SwmsStep = {
      id: generateId('st'),
      stepNumber: editingDoc.steps.length + 1,
      task: '',
      hazards: '',
      initialLikelihood: 3,
      initialConsequence: 3,
      controls: '',
      residualLikelihood: 1,
      residualConsequence: 2,
      responsibleRole: 'Trade Crew',
    };
    setEditingDoc({ ...editingDoc, steps: [...editingDoc.steps, nextStep] });
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    if (!editingDoc) return;
    const target = index + direction;
    if (target < 0 || target >= editingDoc.steps.length) return;
    const copy = [...editingDoc.steps];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setEditingDoc({
      ...editingDoc,
      steps: copy.map((s, i) => ({ ...s, stepNumber: i + 1 })),
    });
  };

  const deleteStep = (stepId: string) => {
    if (!editingDoc || editingDoc.steps.length <= 1) return;
    setEditingDoc({
      ...editingDoc,
      steps: editingDoc.steps
        .filter((s) => s.id !== stepId)
        .map((s, i) => ({ ...s, stepNumber: i + 1 })),
    });
  };

  const handleAddSignOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoc || !workerName.trim()) return;
    const nowIso = new Date().toISOString();
    const docVersion = selectedDoc.version || '1.0';
    const bindingHash = await computeSignatureBindingHash({
      documentId: selectedDoc.referenceCode,
      version: docVersion,
      signerName: workerName.trim(),
      signedAt: nowIso,
      summary: `${selectedDoc.title}|${selectedDoc.steps.length}steps`,
    });
    const updated: SwmsDocument = {
      ...selectedDoc,
      updatedAt: nowIso,
      signOffs: [
        ...selectedDoc.signOffs,
        {
          id: generateId('so'),
          workerName: workerName.trim(),
          role: workerRole.trim() || 'Trade Worker',
          licenseOrCard: workerCard.trim() || 'Verified on site',
          signatureDataUrl: workerSignature,
          signedAt: nowIso,
          documentVersion: docVersion,
          bindingHash,
        },
      ],
    };
    onUpdateSwms(updated);
    setWorkerName('');
    setWorkerRole('');
    setWorkerCard('');
    setWorkerSignature(null);
    setShowSigPad(false);
    onNotify(`Recorded version-bound digital SWMS sign-off (v${docVersion}) for ${workerName.trim()}.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            SWMS & Job Safety Analyses
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Build Safe Work Method Statements from trade templates, edit risk steps and controls, capture digital signatures, and export branded PDFs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowTemplateModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          New SWMS from Template
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* SWMS List */}
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden no-print">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Site SWMS Register ({swmsList.length})
            </span>
            <FileSpreadsheet className="h-4 w-4 text-slate-400" />
          </div>
          {swmsList.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No SWMS created for this site yet. Pick a template to create one in seconds.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {swmsList.map((doc) => {
                const active = selectedDoc?.id === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(doc.id);
                      setEditingDoc(null);
                    }}
                    className={`w-full text-left p-4 transition-colors ${
                      active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div className={`text-xs font-mono ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      {doc.referenceCode} · {doc.status}
                    </div>
                    <p className="mt-1 text-sm font-medium leading-snug">{doc.title}</p>
                    <p className={`mt-1 text-xs ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      {doc.trade} · {doc.steps.length} steps · {doc.signOffs.length} signed off
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* SWMS Detail or Full Step Editor */}
        <div className="xl:col-span-8">
          {!selectedDoc ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
              <p className="text-sm font-semibold text-slate-900">Select or create a SWMS document</p>
              <p className="mt-1 text-xs text-slate-500">
                High-Risk Construction Work requires a documented Safe Work Method Statement signed by all crew prior to starting work.
              </p>
            </div>
          ) : editingDoc && editingDoc.id === selectedDoc.id ? (
            /* FULL SWMS USER EDITOR */
            <form
              onSubmit={handleSaveEdit}
              className="bg-white border border-slate-200 rounded-lg overflow-hidden"
            >
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Editing SWMS — {editingDoc.referenceCode}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Edit document details, high-risk scope, PPE, and step-by-step hazard controls
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingDoc(null)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
              </div>

              <div className="p-6 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      SWMS Document Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingDoc.title}
                      onChange={(e) => setEditingDoc({ ...editingDoc, title: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Trade / Activity Scope *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingDoc.trade}
                      onChange={(e) => setEditingDoc({ ...editingDoc, trade: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Principal Contractor
                    </label>
                    <input
                      type="text"
                      value={editingDoc.principalContractor}
                      onChange={(e) =>
                        setEditingDoc({ ...editingDoc, principalContractor: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Prepared By</label>
                    <input
                      type="text"
                      value={editingDoc.preparedBy}
                      onChange={(e) => setEditingDoc({ ...editingDoc, preparedBy: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                      <select
                        value={editingDoc.status}
                        onChange={(e) =>
                          setEditingDoc({
                            ...editingDoc,
                            status: e.target.value as SwmsDocument['status'],
                          })
                        }
                        className="w-full rounded-md border border-slate-300 px-2.5 py-2 text-xs"
                      >
                        <option value="Active">Active</option>
                        <option value="Under Review">Under Review</option>
                        <option value="Archived">Archived</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Review Date</label>
                      <input
                        type="date"
                        value={editingDoc.reviewDate}
                        onChange={(e) =>
                          setEditingDoc({ ...editingDoc, reviewDate: e.target.value })
                        }
                        className="w-full rounded-md border border-slate-300 px-2 py-2 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Legislation & Codes of Practice Reference ({jurisdiction.code})
                  </label>
                  <input
                    type="text"
                    value={editingDoc.legislationRef}
                    onChange={(e) => setEditingDoc({ ...editingDoc, legislationRef: e.target.value })}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Implementation, Monitoring &amp; Review Method * (Mandatory — WHS Reg 299(2)(c))
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={editingDoc.monitoringAndReviewMethod ?? ''}
                    onChange={(e) =>
                      setEditingDoc({ ...editingDoc, monitoringAndReviewMethod: e.target.value })
                    }
                    placeholder="Describe how controls will be implemented on site, monitored daily by supervisors, and reviewed after site changes or incidents..."
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Revision Change Note (saved to v{bumpSwmsVersion(editingDoc.version)} audit log)
                  </label>
                  <input
                    type="text"
                    value={revisionSummary}
                    onChange={(e) => setRevisionSummary(e.target.value)}
                    placeholder="e.g. Added scissor lift spotter control after Level 3 walk-through"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      High-Risk Construction Work (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={editingDoc.highRiskActivities.join('\n')}
                      onChange={(e) =>
                        setEditingDoc({
                          ...editingDoc,
                          highRiskActivities: e.target.value
                            .split('\n')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Mandatory PPE (comma separated)
                    </label>
                    <textarea
                      rows={3}
                      value={editingDoc.requiredPpe.join(', ')}
                      onChange={(e) =>
                        setEditingDoc({
                          ...editingDoc,
                          requiredPpe: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Step-by-Step Editor */}
                <div className="pt-4 border-t border-slate-200 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Work Steps, Hazards & Control Measures ({editingDoc.steps.length})
                      </h3>
                      <p className="text-xs text-slate-500">
                        Adjust Likelihood (L) and Consequence (C) 1–5 to calculate Initial and Residual risk
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addEditStep}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Step
                    </button>
                  </div>

                  <div className="space-y-4">
                    {editingDoc.steps.map((step, idx) => {
                      const initScore = calculateRiskScore(
                        step.initialLikelihood,
                        step.initialConsequence
                      );
                      const resScore = calculateRiskScore(
                        step.residualLikelihood,
                        step.residualConsequence
                      );
                      return (
                        <div
                          key={step.id}
                          className="p-4 rounded-md border border-slate-200 bg-slate-50/70 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono font-semibold text-slate-800">
                              Step {String(idx + 1).padStart(2, '0')}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => moveStep(idx, -1)}
                                disabled={idx === 0}
                                aria-label="Move step up"
                                className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveStep(idx, 1)}
                                disabled={idx === editingDoc.steps.length - 1}
                                aria-label="Move step down"
                                className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              {editingDoc.steps.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => deleteStep(step.id)}
                                  aria-label="Delete step"
                                  className="p-1 text-slate-400 hover:text-red-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Work Task *
                              </label>
                              <input
                                type="text"
                                required
                                value={step.task}
                                onChange={(e) => updateEditStep(step.id, { task: e.target.value })}
                                placeholder="Describe work step..."
                                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Responsible Role
                              </label>
                              <input
                                type="text"
                                value={step.responsibleRole}
                                onChange={(e) =>
                                  updateEditStep(step.id, { responsibleRole: e.target.value })
                                }
                                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Identified Hazards
                              </label>
                              <textarea
                                rows={2}
                                value={step.hazards}
                                onChange={(e) => updateEditStep(step.id, { hazards: e.target.value })}
                                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                Control Measures
                              </label>
                              <textarea
                                rows={2}
                                value={step.controls}
                                onChange={(e) => updateEditStep(step.id, { controls: e.target.value })}
                                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-600">Initial Risk:</span>
                              <select
                                aria-label="Initial likelihood"
                                value={step.initialLikelihood}
                                onChange={(e) =>
                                  updateEditStep(step.id, {
                                    initialLikelihood: Number(e.target.value),
                                  })
                                }
                                className="rounded border border-slate-300 bg-white px-1.5 py-1 font-mono text-xs"
                              >
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <option key={n} value={n}>
                                    L{n}
                                  </option>
                                ))}
                              </select>
                              <select
                                aria-label="Initial consequence"
                                value={step.initialConsequence}
                                onChange={(e) =>
                                  updateEditStep(step.id, {
                                    initialConsequence: Number(e.target.value),
                                  })
                                }
                                className="rounded border border-slate-300 bg-white px-1.5 py-1 font-mono text-xs"
                              >
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <option key={n} value={n}>
                                    C{n}
                                  </option>
                                ))}
                              </select>
                              <span
                                className={`font-mono ${getRiskTextClass(getRiskLevel(initScore))}`}
                              >
                                {getRiskLevel(initScore)} ({initScore})
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-600">Residual Risk:</span>
                              <select
                                aria-label="Residual likelihood"
                                value={step.residualLikelihood}
                                onChange={(e) =>
                                  updateEditStep(step.id, {
                                    residualLikelihood: Number(e.target.value),
                                  })
                                }
                                className="rounded border border-slate-300 bg-white px-1.5 py-1 font-mono text-xs"
                              >
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <option key={n} value={n}>
                                    L{n}
                                  </option>
                                ))}
                              </select>
                              <select
                                aria-label="Residual consequence"
                                value={step.residualConsequence}
                                onChange={(e) =>
                                  updateEditStep(step.id, {
                                    residualConsequence: Number(e.target.value),
                                  })
                                }
                                className="rounded border border-slate-300 bg-white px-1.5 py-1 font-mono text-xs"
                              >
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <option key={n} value={n}>
                                    C{n}
                                  </option>
                                ))}
                              </select>
                              <span
                                className={`font-mono ${getRiskTextClass(getRiskLevel(resScore))}`}
                              >
                                {getRiskLevel(resScore)} ({resScore})
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const nowIso = new Date().toISOString();
                      const archived: SwmsDocument = {
                        ...editingDoc,
                        status: 'Archived',
                        archivedAt: nowIso,
                        retentionLockedUntil:
                          editingDoc.retentionLockedUntil || calculateRetentionUntil(2, nowIso),
                        updatedAt: nowIso,
                      };
                      onUpdateSwms(archived);
                      setEditingDoc(null);
                      onNotify(
                        `Soft-archived ${editingDoc.referenceCode} with statutory 2-year WHS retention lock (until ${archived.retentionLockedUntil}).`
                      );
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-md"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Archive SWMS (2-Yr Retention Lock)
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingDoc(null)}
                      className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md"
                    >
                      <Check className="h-4 w-4" />
                      Save as v{bumpSwmsVersion(editingDoc.version)}
                    </button>
                  </div>
                </div>
              </div>
            </form>
          ) : (
            /* BRANDED DIGITAL & PRINTABLE SWMS VIEW */
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 no-print">
                <span className="text-xs font-medium text-slate-600">
                  Digital & Printable Compliance Document
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingDoc(selectedDoc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit SWMS
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const file = await exportSwmsPdfAsync(selectedDoc, site, branding);
                      onNotify(`Downloaded branded PDF: ${file}`);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmailModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Email PDF
                  </button>
                </div>
              </div>

              <DocumentHeaderBanner
                branding={branding}
                documentLabel="SAFE WORK METHOD STATEMENT"
                referenceCode={selectedDoc.referenceCode}
              />

              <div className="divide-y divide-slate-200">
                <div className="p-6">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-900">
                      {selectedDoc.referenceCode} · v{selectedDoc.version || '1.0'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedDoc.trade}</span>
                    <span aria-hidden="true">·</span>
                    <span>Principal Contractor: {selectedDoc.principalContractor || site.principalContractor}</span>
                    <span aria-hidden="true">·</span>
                    <span>Review: {formatDateShort(selectedDoc.reviewDate)}</span>
                    {selectedDoc.retentionLockedUntil && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-600">
                          Retain Until {selectedDoc.retentionLockedUntil}
                        </span>
                      </>
                    )}
                  </div>
                  <h2 className="mt-1.5 text-xl font-bold text-slate-900">{selectedDoc.title}</h2>
                  {selectedDoc.legislationRef && (
                    <p className="mt-1 text-xs text-slate-500">
                      Legislation & Codes ({jurisdiction.code}): {selectedDoc.legislationRef}
                    </p>
                  )}

                  <div className="mt-4 p-3.5 rounded-md border border-slate-200 bg-slate-50">
                    <p className="text-xs font-semibold text-slate-800">
                      Implementation, Monitoring &amp; Review Method (WHS Reg 299(2)(c))
                    </p>
                    <p className="mt-1 text-xs text-slate-700 leading-relaxed">
                      {selectedDoc.monitoringAndReviewMethod ||
                        'Missing statutory monitoring and review method — click Edit SWMS to complete for WHS compliance.'}
                    </p>
                  </div>

                  {selectedDoc.highRiskActivities.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs font-semibold text-slate-700">
                        High-Risk Construction Work Scope
                      </p>
                      <ul className="mt-1.5 space-y-1 text-xs text-slate-600 list-disc pl-4">
                        {selectedDoc.highRiskActivities.map((act) => (
                          <li key={act}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {selectedDoc.requiredPpe.length > 0 && (
                    <div className="mt-4">
                      <p className="text-xs font-semibold text-slate-700">Mandatory PPE</p>
                      <p className="mt-1 text-xs text-slate-700">
                        {selectedDoc.requiredPpe.join(' · ')}
                      </p>
                    </div>
                  )}
                </div>

                {/* Risk Control Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                        <th className="py-3 px-4 w-12">Step</th>
                        <th className="py-3 px-4">Work Task & Identified Hazards</th>
                        <th className="py-3 px-4 whitespace-nowrap">Initial</th>
                        <th className="py-3 px-4">Control Measures</th>
                        <th className="py-3 px-4 whitespace-nowrap">Residual</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {selectedDoc.steps.map((step) => {
                        const initScore = calculateRiskScore(
                          step.initialLikelihood,
                          step.initialConsequence
                        );
                        const resScore = calculateRiskScore(
                          step.residualLikelihood,
                          step.residualConsequence
                        );
                        const initLevel = getRiskLevel(initScore);
                        const resLevel = getRiskLevel(resScore);
                        return (
                          <tr key={step.id} className="align-top">
                            <td className="py-4 px-4 font-mono font-semibold text-slate-700">
                              {String(step.stepNumber).padStart(2, '0')}
                            </td>
                            <td className="py-4 px-4 space-y-1.5 max-w-xs">
                              <p className="font-semibold text-slate-900">{step.task}</p>
                              <p className="text-slate-600">
                                <span className="font-medium text-slate-700">Hazards:</span>{' '}
                                {step.hazards}
                              </p>
                            </td>
                            <td
                              className={`py-4 px-4 font-mono whitespace-nowrap tabular-nums ${getRiskTextClass(
                                initLevel
                              )}`}
                            >
                              {initLevel} ({initScore})
                            </td>
                            <td className="py-4 px-4 text-slate-700 leading-relaxed max-w-sm">
                              <p>{step.controls}</p>
                              <p className="mt-1 text-slate-500">
                                Responsible: {step.responsibleRole}
                              </p>
                            </td>
                            <td
                              className={`py-4 px-4 font-mono whitespace-nowrap tabular-nums ${getRiskTextClass(
                                resLevel
                              )}`}
                            >
                              {resLevel} ({resScore})
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Worker Sign-Off & Digital Signature */}
                <div className="p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Worker Consultation & Digital Sign-Off ({selectedDoc.signOffs.length})
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Signed names and digital signatures appear on the exported PDF compliance register
                      </p>
                    </div>
                  </div>

                  {selectedDoc.signOffs.length > 0 && (
                    <div className="overflow-x-auto border border-slate-200 rounded-md">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                            <th className="py-2.5 px-3">Worker Name</th>
                            <th className="py-2.5 px-3">Role / Trade</th>
                            <th className="py-2.5 px-3">White Card / Licence</th>
                            <th className="py-2.5 px-3">Signature</th>
                            <th className="py-2.5 px-3 text-right">Signed Timestamp</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {selectedDoc.signOffs.map((so) => {
                            const signedOlderVersion =
                              so.documentVersion &&
                              selectedDoc.version &&
                              so.documentVersion !== selectedDoc.version;
                            return (
                              <tr key={so.id} className={signedOlderVersion ? 'bg-amber-50/70' : ''}>
                                <td className="py-2.5 px-3 font-medium text-slate-900">
                                  <div>{so.workerName}</div>
                                  {signedOlderVersion && (
                                    <div className="text-[10px] font-semibold text-amber-800">
                                      Signed v{so.documentVersion} — Re-sign v{selectedDoc.version}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-slate-600">{so.role}</td>
                                <td className="py-2.5 px-3 font-mono text-slate-700">
                                  {so.licenseOrCard}
                                </td>
                                <td className="py-2 px-3">
                                  {so.signatureDataUrl ? (
                                    <img
                                      src={so.signatureDataUrl}
                                      alt={`${so.workerName} signature`}
                                      className="h-7 w-auto object-contain"
                                    />
                                  ) : (
                                    <span className="text-slate-400">Digital ack</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono text-slate-500 text-right tabular-nums">
                                  <div>{formatDateTime(so.signedAt)}</div>
                                  {so.bindingHash && (
                                    <div className="text-[10px] text-slate-400">
                                      v{so.documentVersion || '1.0'} · {so.bindingHash.slice(0, 12)}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <form onSubmit={(e) => void handleAddSignOff(e)} className="space-y-3 pt-2 no-print">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="text"
                        required
                        value={workerName}
                        onChange={(e) => setWorkerName(e.target.value)}
                        placeholder="Worker full name *"
                        className="sm:col-span-4 rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-orange-600 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={workerRole}
                        onChange={(e) => setWorkerRole(e.target.value)}
                        placeholder="Role / trade"
                        className="sm:col-span-3 rounded-md border border-slate-300 px-3 py-2 text-xs focus:border-orange-600 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={workerCard}
                        onChange={(e) => setWorkerCard(e.target.value)}
                        placeholder="White Card / licence #"
                        className="sm:col-span-3 rounded-md border border-slate-300 px-3 py-2 text-xs font-mono focus:border-orange-600 focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Sign Off
                      </button>
                    </div>
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowSigPad((v) => !v)}
                        className="text-xs font-medium text-orange-700 hover:text-orange-800"
                      >
                        {showSigPad ? 'Hide Signature Pad' : '+ Add Drawn Digital Signature'}
                      </button>
                      {showSigPad && (
                        <div className="mt-2 max-w-md">
                          <SignaturePad
                            value={workerSignature}
                            onChange={setWorkerSignature}
                            label="Worker Signature"
                          />
                        </div>
                      )}
                    </div>
                  </form>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* SWMS Template Library Modal */}
      {showTemplateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px] no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Create SWMS from Template Library
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Choose a high-risk construction template — you can add, edit, or reorder every work step
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplateModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
              {SWMS_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => createFromTemplate(tpl)}
                  className="text-left p-4 rounded-lg border border-slate-200 hover:border-orange-600 hover:bg-orange-50/30 transition-colors flex flex-col justify-between gap-2"
                >
                  <div>
                    <p className="text-xs text-slate-500">
                      {tpl.trade} · <span className="font-mono">{tpl.steps.length} steps</span>
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">{tpl.name}</p>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{tpl.summary}</p>
                  </div>
                  <span className="text-xs font-medium text-orange-700">Use Template →</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => createFromTemplate(undefined)}
                className="text-left p-4 rounded-lg border border-dashed border-slate-300 hover:border-slate-900 hover:bg-slate-50 transition-colors flex flex-col justify-between gap-2"
              >
                <div>
                  <p className="text-xs text-slate-500">Custom Document</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">Blank Custom SWMS</p>
                  <p className="mt-1 text-xs text-slate-600">
                    Build a bespoke Safe Work Method Statement from scratch with your business branding.
                  </p>
                </div>
                <span className="text-xs font-medium text-slate-900">Start Blank →</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Email PDF Modal */}
      {selectedDoc && (
        <EmailPdfModal
          open={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          documentTitle={selectedDoc.title}
          referenceCode={selectedDoc.referenceCode}
          defaultSubject={`SWMS Submission — ${selectedDoc.title} (${selectedDoc.referenceCode})`}
          defaultBody={`Hi,\n\nPlease find attached our Safe Work Method Statement (${selectedDoc.referenceCode}) for ${selectedDoc.title} at ${site.name}.\n\nTrade: ${selectedDoc.trade}\nPrepared By: ${selectedDoc.preparedBy}\nCrew Sign-Offs Recorded: ${selectedDoc.signOffs.length}\n\nRegards,\n${branding.safetyContact}\n${branding.companyName}`}
          onGeneratePdf={() => exportSwmsPdfAsync(selectedDoc, site, branding)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
