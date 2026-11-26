import React, { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileBarChart2,
  Mail,
  Play,
  Plus,
  Printer,
  Save,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { INSPECTION_TEMPLATES } from '../data/seedData';
import {
  AssessmentCategory,
  ChecklistDraft,
  ChecklistResult,
  CompanyBranding,
  HazardItem,
  InspectionItem,
  InspectionRecord,
  InspectionTemplate,
  PlantDetails,
  PlantVerdict,
  Site,
} from '../types/ohs';
import { formatDateShort, formatDateTime, generateId } from '../utils/ohsHelpers';
import { exportInspectionPdfAsync } from '../utils/pdfLoader';
import { DocumentHeaderBanner } from './DocumentHeaderBanner';
import { EmailPdfModal } from './EmailPdfModal';
import { SignaturePad } from './SignaturePad';

interface InspectionsViewProps {
  site: Site;
  branding: CompanyBranding;
  inspections: InspectionRecord[];
  customTemplates: InspectionTemplate[];
  checklistDrafts: ChecklistDraft[];
  onSaveInspection: (record: InspectionRecord) => void;
  onSaveCustomTemplate: (template: InspectionTemplate) => void;
  onSaveChecklistDraft: (draft: ChecklistDraft) => void;
  onDeleteChecklistDraft: (draftId: string) => void;
  onRaiseHazardFromInspection: (hazard: HazardItem) => void;
  onNotify: (message: string) => void;
}

const DEFAULT_PLANT_DETAILS: PlantDetails = {
  assetName: '',
  makeModel: '',
  serialOrRego: '',
  serviceDueDate: '',
  operatorLicence: '',
  verdict: 'Fit for Use',
};

export const InspectionsView: React.FC<InspectionsViewProps> = ({
  site,
  branding,
  inspections,
  customTemplates,
  checklistDrafts,
  onSaveInspection,
  onSaveCustomTemplate,
  onSaveChecklistDraft,
  onDeleteChecklistDraft,
  onRaiseHazardFromInspection,
  onNotify,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | AssessmentCategory>('all');
  const [sectorFilter, setSectorFilter] = useState<string>('All Sectors');
  const [activeTemplate, setActiveTemplate] = useState<InspectionTemplate | null>(null);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [inspector, setInspector] = useState(site.siteSupervisor);
  const [area, setArea] = useState('Active Work Zone');
  const [plantDetails, setPlantDetails] = useState<PlantDetails>(DEFAULT_PLANT_DETAILS);
  const [draftItems, setDraftItems] = useState<InspectionItem[]>([]);
  const [newItemCategory, setNewItemCategory] = useState('General Safety');
  const [newItemPrompt, setNewItemPrompt] = useState('');
  const [overallNotes, setOverallNotes] = useState('');
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [viewingRecord, setViewingRecord] = useState<InspectionRecord | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  const allTemplates = [...INSPECTION_TEMPLATES, ...customTemplates];
  const availableSectors = [
    'All Sectors',
    ...Array.from(
      new Set(allTemplates.map((t) => t.sector || 'Construction & Trades'))
    ),
  ];

  const visibleTemplates = allTemplates.filter((t) => {
    if (categoryFilter !== 'all' && t.assessmentType !== categoryFilter) return false;
    if (sectorFilter !== 'All Sectors' && (t.sector || 'Construction & Trades') !== sectorFilter) {
      return false;
    }
    return true;
  });

  const visibleRecords =
    categoryFilter === 'all'
      ? inspections
      : inspections.filter((r) => r.assessmentType === categoryFilter);

  const startInspection = (template: InspectionTemplate) => {
    setActiveTemplate(template);
    setActiveDraftId(null);
    setCustomTitle(template.name);
    setInspector(site.siteSupervisor);
    setArea(template.assessmentType === 'plant' ? 'Plant Compound / Work Bay' : 'Active Work Zone');
    setPlantDetails({
      ...DEFAULT_PLANT_DETAILS,
      assetName:
        template.assessmentType === 'plant'
          ? template.name.replace(' Pre-Start Assessment', '').replace(' Pre-Start Inspection', '')
          : '',
    });
    setOverallNotes('');
    setSignatureDataUrl(null);
    setDraftItems(
      template.items.map((item) => ({
        id: generateId('chk'),
        category: item.category,
        prompt: item.prompt,
        result: 'Unchecked',
        notes: '',
      }))
    );
  };

  const startBlankChecklist = (assessmentType: AssessmentCategory) => {
    const blankTpl: InspectionTemplate = {
      id: generateId('tpl-new'),
      name:
        assessmentType === 'plant'
          ? 'Custom Plant & Machinery Daily Checklist'
          : 'Custom Daily Workplace Safety Checklist',
      assessmentType,
      sector: 'Custom Workplace',
      frequency: 'Daily',
      description: 'Supervisor-created custom daily safety checklist.',
      isCustom: true,
      items: [
        {
          id: generateId('itm'),
          category: 'Access & Egress',
          prompt: 'Emergency exits, walkways, and access paths are clear and unobstructed.',
        },
        {
          id: generateId('itm'),
          category: 'PPE & Briefing',
          prompt: 'All staff have completed daily briefing and are wearing mandatory PPE.',
        },
        {
          id: generateId('itm'),
          category: 'Equipment & Controls',
          prompt: 'Tools, guards, first aid kit, and hazard controls are verified safe for shift.',
        },
      ],
    };
    startInspection(blankTpl);
  };

  const resumeDraft = (draft: ChecklistDraft) => {
    setActiveTemplate({
      id: draft.templateId,
      name: draft.templateName,
      assessmentType: draft.assessmentType,
      frequency: 'Daily',
      description: 'Resumed daily safety checklist draft.',
      items: draft.items.map((i) => ({ id: i.id, category: i.category, prompt: i.prompt })),
    });
    setActiveDraftId(draft.id);
    setCustomTitle(draft.templateName);
    setInspector(draft.inspector);
    setArea(draft.area);
    setPlantDetails(draft.plantDetails ?? DEFAULT_PLANT_DETAILS);
    setDraftItems(draft.items);
    setOverallNotes(draft.overallNotes);
    setSignatureDataUrl(draft.signatureDataUrl ?? null);
  };

  const handleSaveDraftProgress = () => {
    if (!activeTemplate || draftItems.length === 0) return;
    const draft: ChecklistDraft = {
      id: activeDraftId ?? generateId('drf'),
      siteId: site.id,
      templateId: activeTemplate.id,
      templateName: customTitle.trim() || activeTemplate.name,
      assessmentType: activeTemplate.assessmentType,
      inspector: inspector.trim() || site.siteSupervisor,
      area: area.trim() || 'Active Work Zone',
      plantDetails:
        activeTemplate.assessmentType === 'plant' ? { ...plantDetails } : undefined,
      items: draftItems,
      overallNotes: overallNotes.trim(),
      signatureDataUrl,
      savedAt: new Date().toISOString(),
    };
    onSaveChecklistDraft(draft);
    setActiveDraftId(draft.id);
    onNotify(
      `Saved daily checklist draft (${checkedCount}/${draftItems.length} items marked off).`
    );
  };

  const handleMarkRemainingPass = () => {
    setDraftItems((prev) =>
      prev.map((it) => (it.result === 'Unchecked' ? { ...it, result: 'Pass' } : it))
    );
  };

  const setItemResult = (itemId: string, result: ChecklistResult) => {
    setDraftItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, result } : it)));
  };

  const setItemNotes = (itemId: string, notes: string) => {
    setDraftItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, notes } : it)));
  };

  const updateItemPrompt = (itemId: string, prompt: string) => {
    setDraftItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, prompt } : it)));
  };

  const removeDraftItem = (itemId: string) => {
    setDraftItems((prev) => prev.filter((it) => it.id !== itemId));
  };

  const handleAddCustomCheckpoint = () => {
    if (!newItemPrompt.trim()) return;
    setDraftItems((prev) => [
      ...prev,
      {
        id: generateId('chk'),
        category: newItemCategory.trim() || 'Custom Check',
        prompt: newItemPrompt.trim(),
        result: 'Unchecked',
        notes: '',
      },
    ]);
    setNewItemPrompt('');
  };

  const handleSaveAsReusableTemplate = () => {
    if (!activeTemplate || draftItems.length === 0) return;
    const saved: InspectionTemplate = {
      id: generateId('tpl'),
      name: `${customTitle.trim() || activeTemplate.name} (Custom)`,
      assessmentType: activeTemplate.assessmentType,
      frequency: activeTemplate.frequency,
      description: `Customised ${activeTemplate.assessmentType} pre-start checklist (${draftItems.length} checkpoints).`,
      isCustom: true,
      items: draftItems.map((it) => ({
        id: generateId('itm'),
        category: it.category,
        prompt: it.prompt,
      })),
    };
    onSaveCustomTemplate(saved);
    onNotify(`Saved reusable template: ${saved.name}`);
  };

  const handleRaiseHazard = (item: InspectionItem) => {
    const nowIso = new Date().toISOString();
    const ref = `HAZ-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 800))}`;
    const newHazard: HazardItem = {
      id: generateId('haz'),
      siteId: site.id,
      referenceCode: ref,
      title: `Pre-Start Defect: ${item.category}`,
      category: item.category,
      location:
        activeTemplate?.assessmentType === 'plant' && plantDetails.assetName
          ? `${plantDetails.assetName} (${area})`
          : area || site.name,
      description: `${item.prompt}${item.notes ? ` — Observation: ${item.notes}` : ''}`,
      likelihood: 3,
      consequence: 3,
      controlType: 'Engineering Controls',
      controlMeasure: 'Rectify failed pre-start item or tag out equipment until verified safe.',
      assignedTo: inspector || site.siteSupervisor,
      dueDate: new Date().toISOString().slice(0, 10),
      status: 'Open',
      reportedBy: inspector || site.siteSupervisor,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onRaiseHazardFromInspection(newHazard);
    setDraftItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, linkedHazardId: ref } : it))
    );
    onNotify(`Logged Hazard ${ref} directly from failed pre-start item.`);
  };

  const handleCompleteInspection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTemplate) return;
    const applicable = draftItems.filter((i) => i.result === 'Pass' || i.result === 'Fail');
    const passed = draftItems.filter((i) => i.result === 'Pass').length;
    const failed = draftItems.filter((i) => i.result === 'Fail').length;
    const passRate = applicable.length > 0 ? Math.round((passed / applicable.length) * 100) : 100;

    const nowIso = new Date().toISOString();
    const prefix = activeTemplate.assessmentType === 'plant' ? 'PLT' : 'INS';
    const ref = `${prefix}-${new Date().getFullYear()}-${String(inspections.length + 90).padStart(
      3,
      '0'
    )}`;

    const record: InspectionRecord = {
      id: generateId('insp'),
      siteId: site.id,
      referenceCode: ref,
      templateId: activeTemplate.id,
      templateName: customTitle.trim() || activeTemplate.name,
      assessmentType: activeTemplate.assessmentType,
      inspector: inspector.trim() || site.siteSupervisor,
      inspectionDate: nowIso.slice(0, 10),
      area: area.trim() || 'Full Site',
      plantDetails:
        activeTemplate.assessmentType === 'plant' ? { ...plantDetails } : undefined,
      items: draftItems,
      overallNotes: overallNotes.trim(),
      passRate,
      failedCount: failed,
      signatureDataUrl,
      completedAt: nowIso,
    };

    onSaveInspection(record);
    if (activeDraftId) {
      onDeleteChecklistDraft(activeDraftId);
      setActiveDraftId(null);
    }
    setActiveTemplate(null);
    setViewingRecord(record);
    onNotify(`Generated Daily Safety Summary Report ${ref} (${passRate}% pass rate).`);
  };

  const checkedCount = draftItems.filter((i) => i.result !== 'Unchecked').length;
  const remainingCount = Math.max(0, draftItems.length - checkedCount);
  const completionPct =
    draftItems.length > 0 ? Math.round((checkedCount / draftItems.length) * 100) : 0;
  const allItemsCompleted = draftItems.length > 0 && checkedCount === draftItems.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Digital Safety Checklists & Pre-Start Assessments
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Create, save, and mark off daily safety requirements across all workplace sectors, and generate an audit-ready summary report once all items are completed.
          </p>
        </div>

        {!activeTemplate && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => startBlankChecklist('site')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Custom Checklist
            </button>
          </div>
        )}
      </div>

      {/* Category & Workplace Sector Filter Strip */}
      {!activeTemplate && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(
              [
                { id: 'all', label: 'All Checklists' },
                { id: 'site', label: 'Daily Workplace & Site' },
                { id: 'plant', label: 'Plant & Equipment' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  categoryFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter templates by workplace sector"
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 self-start sm:self-auto"
          >
            {availableSectors.map((sec) => (
              <option key={sec} value={sec}>
                {sec}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Active Editable Daily Safety Checklist Runner */}
      {activeTemplate ? (
        <form
          onSubmit={handleCompleteInspection}
          className="bg-white border border-slate-200 rounded-lg overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-slate-200 space-y-3 bg-slate-50">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-slate-500">
                  {activeTemplate.assessmentType === 'plant'
                    ? 'Plant & Equipment Pre-Start'
                    : 'Daily Workplace Safety Checklist'}{' '}
                  · Progress:{' '}
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {checkedCount}/{draftItems.length} ({completionPct}%)
                  </span>
                </p>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  aria-label="Checklist title"
                  className="mt-1 text-base font-semibold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-orange-600 focus:outline-none w-full max-w-xl"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSaveDraftProgress}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Progress
                </button>
                <button
                  type="button"
                  onClick={handleSaveAsReusableTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  Save as Template
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTemplate(null);
                    setActiveDraftId(null);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                  Close
                </button>
              </div>
            </div>

            {/* Live Completion Progress Bar */}
            <div className="space-y-1.5">
              <div className="h-2 w-full bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    allItemsCompleted ? 'bg-emerald-600' : 'bg-orange-600'
                  }`}
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className={allItemsCompleted ? 'text-emerald-700 font-medium' : 'text-slate-600'}>
                  {allItemsCompleted
                    ? 'All daily safety requirements marked off — ready to generate Summary Report.'
                    : `${remainingCount} ${
                        remainingCount === 1 ? 'requirement' : 'requirements'
                      } remaining to unlock the Daily Safety Summary Report.`}
                </span>
                {remainingCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkRemainingPass}
                    className="text-orange-700 hover:text-orange-800 font-medium whitespace-nowrap"
                  >
                    Mark Remaining as Pass
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Core Header Metadata */}
          <div className="p-6 border-b border-slate-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Inspector / Operator Name *
                </label>
                <input
                  type="text"
                  required
                  value={inspector}
                  onChange={(e) => setInspector(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Inspected Area / Work Bay *
                </label>
                <input
                  type="text"
                  required
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Plant & Machinery Specific Fields */}
            {activeTemplate.assessmentType === 'plant' && (
              <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Plant / Equipment Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={plantDetails.assetName}
                    onChange={(e) =>
                      setPlantDetails({ ...plantDetails, assetName: e.target.value })
                    }
                    placeholder="e.g. Electric Scissor Lift #2"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Make & Model
                  </label>
                  <input
                    type="text"
                    value={plantDetails.makeModel}
                    onChange={(e) =>
                      setPlantDetails({ ...plantDetails, makeModel: e.target.value })
                    }
                    placeholder="e.g. Skyjack SJIII 3219"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Serial / Rego / Plant ID
                  </label>
                  <input
                    type="text"
                    value={plantDetails.serialOrRego}
                    onChange={(e) =>
                      setPlantDetails({ ...plantDetails, serialOrRego: e.target.value })
                    }
                    placeholder="EQ-408"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Next Service / Test Tag Due
                  </label>
                  <input
                    type="date"
                    value={plantDetails.serviceDueDate}
                    onChange={(e) =>
                      setPlantDetails({ ...plantDetails, serviceDueDate: e.target.value })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Operator Licence / VOC #
                  </label>
                  <input
                    type="text"
                    value={plantDetails.operatorLicence}
                    onChange={(e) =>
                      setPlantDetails({ ...plantDetails, operatorLicence: e.target.value })
                    }
                    placeholder="EWP-VOC-22904"
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Operational Verdict *
                  </label>
                  <select
                    value={plantDetails.verdict}
                    onChange={(e) =>
                      setPlantDetails({
                        ...plantDetails,
                        verdict: e.target.value as PlantVerdict,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-medium"
                  >
                    <option value="Fit for Use">Fit for Use</option>
                    <option value="Conditional — Minor Defects">
                      Conditional — Minor Defects
                    </option>
                    <option value="Tagged Out of Service">Tagged Out of Service</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Editable Checkpoints */}
          <div className="divide-y divide-slate-200">
            {draftItems.map((item, idx) => (
              <div key={item.id} className="p-5 space-y-3">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono">{String(idx + 1).padStart(2, '0')}.</span>
                      <span>{item.category}</span>
                      <button
                        type="button"
                        onClick={() => removeDraftItem(item.id)}
                        aria-label="Remove checkpoint"
                        className="ml-auto md:ml-2 text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={item.prompt}
                      onChange={(e) => updateItemPrompt(item.id, e.target.value)}
                      className="mt-1 w-full text-sm font-medium text-slate-900 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-orange-600 focus:outline-none py-0.5"
                    />
                  </div>

                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0 self-start">
                    {(['Pass', 'Fail', 'N/A'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setItemResult(item.id, opt)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          item.result === opt
                            ? opt === 'Pass'
                              ? 'bg-emerald-700 text-white'
                              : opt === 'Fail'
                              ? 'bg-red-700 text-white'
                              : 'bg-slate-800 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                  <input
                    type="text"
                    value={item.notes}
                    onChange={(e) => setItemNotes(item.id, e.target.value)}
                    placeholder="Add defect or observation note (optional)"
                    className="flex-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-orange-600 focus:bg-white focus:outline-none"
                  />
                  {item.result === 'Fail' &&
                    (item.linkedHazardId ? (
                      <span className="text-xs font-mono text-emerald-700 whitespace-nowrap">
                        Logged as {item.linkedHazardId}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleRaiseHazard(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-md whitespace-nowrap"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Raise Hazard
                      </button>
                    ))}
                </div>
              </div>
            ))}

            {/* Add Custom Checkpoint Row */}
            <div className="p-5 bg-slate-50/70 flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={newItemCategory}
                onChange={(e) => setNewItemCategory(e.target.value)}
                placeholder="Category"
                className="sm:w-44 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={newItemPrompt}
                onChange={(e) => setNewItemPrompt(e.target.value)}
                placeholder="Add custom site or plant checkpoint..."
                className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={handleAddCustomCheckpoint}
                className="inline-flex items-center justify-center gap-1 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Checkpoint
              </button>
            </div>
          </div>

          {/* Summary Notes & Digital Signature */}
          <div className="p-6 border-t border-slate-200 bg-slate-50 space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Overall Assessment Notes & Follow-Up
                </label>
                <textarea
                  rows={4}
                  value={overallNotes}
                  onChange={(e) => setOverallNotes(e.target.value)}
                  placeholder="Record any defects, tag-out actions, or supervisor handover notes..."
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>
              <SignaturePad
                value={signatureDataUrl}
                onChange={setSignatureDataUrl}
                label="Inspector / Operator Digital Signature"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="text-xs text-slate-600">
                {allItemsCompleted
                  ? '100% of items completed. Generate your printable & PDF Daily Safety Summary Report.'
                  : `Mark off all ${remainingCount} remaining ${
                      remainingCount === 1 ? 'item' : 'items'
                    } or save progress to resume later.`}
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSaveDraftProgress}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Draft
                </button>
                <button
                  type="submit"
                  disabled={!allItemsCompleted}
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 disabled:opacity-50 rounded-md whitespace-nowrap"
                >
                  <FileBarChart2 className="h-4 w-4" />
                  Generate Summary Report
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : (
        <>
          {/* Saved In-Progress Daily Checklist Drafts */}
          {checklistDrafts.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-lg overflow-hidden no-print">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Saved In-Progress Daily Checklists ({checklistDrafts.length})
                </h2>
                <span className="text-xs text-slate-500">Resume marking off remaining items</span>
              </div>
              <div className="divide-y divide-slate-200">
                {checklistDrafts.map((drf) => {
                  const done = drf.items.filter((i) => i.result !== 'Unchecked').length;
                  return (
                    <div
                      key={drf.id}
                      className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">{drf.templateName}</p>
                        <p className="text-xs text-slate-500">
                          {drf.inspector} · {drf.area} ·{' '}
                          <span className="font-mono tabular-nums text-slate-700 font-medium">
                            {done}/{drf.items.length} completed
                          </span>{' '}
                          · Saved {formatDateTime(drf.savedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => resumeDraft(drf)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Resume Checklist
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteChecklistDraft(drf.id);
                            onNotify('Deleted saved checklist draft.');
                          }}
                          aria-label="Delete draft"
                          className="p-1.5 text-slate-400 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Templates Grid */}
          <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 no-print">
            {visibleTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    {tpl.assessmentType === 'plant' ? (
                      <Wrench className="h-3.5 w-3.5 text-orange-700 shrink-0" />
                    ) : (
                      <ClipboardCheck className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    )}
                    <span className="truncate">
                      {tpl.sector || (tpl.assessmentType === 'plant' ? 'Plant Pre-Start' : 'Construction & Trades')} ·{' '}
                      <span className="font-mono tabular-nums">{tpl.items.length} items</span>
                    </span>
                  </p>
                  <h2 className="mt-1.5 text-sm font-semibold text-slate-900 leading-snug">
                    {tpl.name}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {tpl.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => startInspection(tpl)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start Checklist
                </button>
              </div>
            ))}
          </section>

          {/* Completed Assessments Register */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden no-print">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Completed Site & Plant Assessments ({visibleRecords.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click any record to preview, print, download branded PDF, or email
                </p>
              </div>
              <ClipboardCheck className="h-4 w-4 text-slate-400" />
            </div>

            {visibleRecords.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500">
                No completed assessments for this filter yet. Start one from the templates above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">Reference</th>
                      <th className="py-3 px-4">Assessment / Plant Asset</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4">Inspector</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4 text-right">Pass Rate</th>
                      <th className="py-3 px-4">Verdict / Failed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {visibleRecords.map((rec) => (
                      <tr
                        key={rec.id}
                        onClick={() => setViewingRecord(rec)}
                        className="cursor-pointer hover:bg-slate-50 transition-colors"
                      >
                        <td className="py-3.5 px-4 font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
                          {rec.referenceCode}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-900">
                            {rec.plantDetails?.assetName || rec.templateName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {rec.plantDetails
                              ? `${rec.plantDetails.makeModel} · ${rec.plantDetails.serialOrRego}`
                              : rec.area}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {rec.assessmentType === 'plant' ? 'Plant / Equipment' : 'Site Pre-Start'}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                          {rec.inspector}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                          {formatDateShort(rec.inspectionDate)}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums font-semibold text-slate-900">
                          {rec.passRate}%
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          {rec.plantDetails ? (
                            <span
                              className={
                                rec.plantDetails.verdict === 'Tagged Out of Service'
                                  ? 'text-red-700 font-semibold'
                                  : rec.plantDetails.verdict === 'Fit for Use'
                                  ? 'text-emerald-700 font-medium'
                                  : 'text-amber-700 font-medium'
                              }
                            >
                              {rec.plantDetails.verdict}
                            </span>
                          ) : (
                            <span
                              className={`font-mono tabular-nums ${
                                rec.failedCount > 0 ? 'text-red-700 font-semibold' : 'text-emerald-700'
                              }`}
                            >
                              {rec.failedCount} failed
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* Branded Assessment Detail & PDF/Email Modal */}
      {viewingRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Toolbar */}
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 no-print">
              <span className="text-xs font-mono font-semibold text-slate-700">
                {viewingRecord.referenceCode}
              </span>
              <div className="flex flex-wrap items-center gap-2">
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
                    const file = await exportInspectionPdfAsync(viewingRecord, site, branding);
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
                <button
                  type="button"
                  onClick={() => setViewingRecord(null)}
                  aria-label="Close detail"
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto flex-1">
              <DocumentHeaderBanner
                branding={branding}
                documentLabel={
                  viewingRecord.assessmentType === 'plant'
                    ? 'PLANT & EQUIPMENT PRE-START'
                    : 'SITE PRE-START ASSESSMENT'
                }
                referenceCode={viewingRecord.referenceCode}
              />

              <div className="p-6 border-b border-slate-200 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Daily Safety Checklist Summary Report
                    </p>
                    <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                      {viewingRecord.templateName}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Supervisor: {viewingRecord.inspector} · Area: {viewingRecord.area} · Completed{' '}
                      {formatDateTime(viewingRecord.completedAt)}
                    </p>
                  </div>
                </div>

                {/* Executive Summary KPI Strip */}
                {(() => {
                  const passedCnt = viewingRecord.items.filter((i) => i.result === 'Pass').length;
                  const failedCnt = viewingRecord.items.filter((i) => i.result === 'Fail').length;
                  const naCnt = viewingRecord.items.filter((i) => i.result === 'N/A').length;
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 rounded-md bg-slate-50 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                      <div className="p-3">
                        <p className="text-[11px] text-slate-500">Compliance Pass Rate</p>
                        <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
                          {viewingRecord.passRate}%
                        </p>
                      </div>
                      <div className="p-3">
                        <p className="text-[11px] text-slate-500">Passed Requirements</p>
                        <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-emerald-700">
                          {passedCnt}
                        </p>
                      </div>
                      <div className="p-3">
                        <p className="text-[11px] text-slate-500">Failed / Defects</p>
                        <p
                          className={`mt-0.5 font-mono text-xl font-semibold tabular-nums ${
                            failedCnt > 0 ? 'text-red-700' : 'text-slate-900'
                          }`}
                        >
                          {failedCnt}
                        </p>
                      </div>
                      <div className="p-3">
                        <p className="text-[11px] text-slate-500">Total Checked / N/A</p>
                        <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
                          {viewingRecord.items.length}{' '}
                          <span className="text-xs font-normal text-slate-500">({naCnt} N/A)</span>
                        </p>
                      </div>
                    </div>
                  );
                })()}

                {viewingRecord.plantDetails && (
                  <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-md bg-slate-50 border border-slate-200 text-xs">
                    <div>
                      <dt className="text-slate-500">Plant / Asset</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">
                        {viewingRecord.plantDetails.assetName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Make & Model</dt>
                      <dd className="font-medium text-slate-900 mt-0.5">
                        {viewingRecord.plantDetails.makeModel || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Serial / Plant ID</dt>
                      <dd className="font-mono text-slate-900 mt-0.5">
                        {viewingRecord.plantDetails.serialOrRego || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Service Due</dt>
                      <dd className="font-mono text-slate-900 mt-0.5">
                        {formatDateShort(viewingRecord.plantDetails.serviceDueDate)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Operator Licence / VOC</dt>
                      <dd className="font-mono text-slate-900 mt-0.5">
                        {viewingRecord.plantDetails.operatorLicence || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Verdict</dt>
                      <dd className="font-semibold text-slate-900 mt-0.5">
                        {viewingRecord.plantDetails.verdict}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>

              <div className="divide-y divide-slate-200">
                {viewingRecord.items.map((item, i) => (
                  <div key={item.id} className="px-6 py-3.5 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">
                        <span className="font-mono">{String(i + 1).padStart(2, '0')}.</span>{' '}
                        {item.category}
                      </p>
                      <p className="text-sm text-slate-900 mt-0.5">{item.prompt}</p>
                      {item.notes && <p className="text-xs text-slate-600 mt-1">Note: {item.notes}</p>}
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                        item.result === 'Pass'
                          ? 'text-emerald-700'
                          : item.result === 'Fail'
                          ? 'text-red-700'
                          : 'text-slate-500'
                      }`}
                    >
                      {item.result}
                    </span>
                  </div>
                ))}
                {viewingRecord.overallNotes && (
                  <div className="px-6 py-4 bg-slate-50">
                    <p className="text-xs font-semibold text-slate-700">Overall Notes</p>
                    <p className="mt-1 text-sm text-slate-800">{viewingRecord.overallNotes}</p>
                  </div>
                )}
                {viewingRecord.signatureDataUrl && (
                  <div className="px-6 py-4 flex items-center gap-4">
                    <img
                      src={viewingRecord.signatureDataUrl}
                      alt={`${viewingRecord.inspector} signature`}
                      className="h-12 w-auto border border-slate-200 rounded bg-white p-1"
                    />
                    <div className="text-xs text-slate-600">
                      <p className="font-medium text-slate-900">Signed by {viewingRecord.inspector}</p>
                      <p className="font-mono">{formatDateTime(viewingRecord.completedAt)}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Email PDF Modal */}
      {viewingRecord && (
        <EmailPdfModal
          open={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          documentTitle={viewingRecord.plantDetails?.assetName || viewingRecord.templateName}
          referenceCode={viewingRecord.referenceCode}
          defaultSubject={`${
            viewingRecord.assessmentType === 'plant' ? 'Plant Pre-Start' : 'Site Pre-Start'
          } Assessment — ${viewingRecord.templateName} (${viewingRecord.referenceCode})`}
          defaultBody={`Hi,\n\nPlease find attached our completed ${
            viewingRecord.assessmentType === 'plant' ? 'Plant & Equipment' : 'Site'
          } Pre-Start Assessment (${viewingRecord.referenceCode}) for ${site.name}.\n\nInspector: ${
            viewingRecord.inspector
          }\nPass Rate: ${viewingRecord.passRate}% (${viewingRecord.failedCount} failed items)${
            viewingRecord.plantDetails
              ? `\nPlant Asset: ${viewingRecord.plantDetails.assetName} (${viewingRecord.plantDetails.verdict})`
              : ''
          }\n\nRegards,\n${branding.safetyContact}\n${branding.companyName}`}
          onGeneratePdf={() => exportInspectionPdfAsync(viewingRecord, site, branding)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
