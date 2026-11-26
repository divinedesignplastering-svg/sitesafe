import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Edit3,
  FileText,
  FlaskConical,
  Mail,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SDS_TEMPLATES } from '../data/seedData';
import { CompanyBranding, SdsDocument, SdsSignalWord, SdsTemplate, Site } from '../types/ohs';
import { formatDateShort, generateId } from '../utils/ohsHelpers';
import { exportSdsPdfAsync } from '../utils/pdfLoader';
import { DocumentHeaderBanner } from './DocumentHeaderBanner';
import { EmailPdfModal } from './EmailPdfModal';

interface SdsViewProps {
  site: Site;
  branding: CompanyBranding;
  sdsList: SdsDocument[];
  onCreateSds: (doc: SdsDocument) => void;
  onUpdateSds: (doc: SdsDocument) => void;
  onDeleteSds: (id: string) => void;
  onNotify: (message: string) => void;
}

export const SdsView: React.FC<SdsViewProps> = ({
  site,
  branding,
  sdsList,
  onCreateSds,
  onUpdateSds,
  onDeleteSds,
  onNotify,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(sdsList[0]?.id ?? null);
  const [search, setSearch] = useState('');
  const [signalFilter, setSignalFilter] = useState<'All' | SdsSignalWord>('All');
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState<SdsDocument | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  const filteredList = sdsList.filter((doc) => {
    if (signalFilter !== 'All' && doc.signalWord !== signalFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        doc.productName.toLowerCase().includes(q) ||
        doc.manufacturer.toLowerCase().includes(q) ||
        doc.referenceCode.toLowerCase().includes(q) ||
        doc.storageLocation.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const selectedDoc =
    filteredList.find((d) => d.id === selectedId) ??
    sdsList.find((d) => d.id === selectedId) ??
    filteredList[0] ??
    null;

  const createFromTemplate = (tpl?: SdsTemplate) => {
    const nowIso = new Date().toISOString();
    const today = nowIso.slice(0, 10);
    const fiveYears = new Date();
    fiveYears.setFullYear(fiveYears.getFullYear() + 5);
    const expiry = fiveYears.toISOString().slice(0, 10);
    const ref = `SDS-${new Date().getFullYear()}-${String(sdsList.length + 1).padStart(3, '0')}`;

    const newDoc: SdsDocument = tpl
      ? {
          id: generateId('sds'),
          siteId: site.id,
          referenceCode: ref,
          ...tpl.defaults,
          status: 'Current',
          updatedAt: nowIso,
        }
      : {
          id: generateId('sds'),
          siteId: site.id,
          referenceCode: ref,
          productName: 'New Site Chemical / Material SDS',
          manufacturer: '',
          supplierPhone: '',
          emergencyPhone: 'Poisons Information Centre — 13 11 26',
          unNumber: 'Not Allocated',
          dgClass: 'Non-Dangerous Good',
          signalWord: 'Warning',
          hazardStatements: ['Enter GHS hazard statements from manufacturer SDS.'],
          storageLocation: site.name,
          maxQuantity: '',
          issueDate: today,
          expiryDate: expiry,
          requiredPpe: ['Safety Glasses', 'Protective Gloves'],
          firstAidEye: 'Flush continuously with clean water for 15 minutes.',
          firstAidSkin: 'Wash thoroughly with soap and water.',
          firstAidInhalation: 'Move to fresh air immediately.',
          firstAidIngestion: 'Rinse mouth; do not induce vomiting; seek medical advice.',
          spillProcedure: 'Contain with absorbent material and prevent entry into drains.',
          fireProcedure: 'Use water spray, foam, dry chemical, or CO2.',
          handlingStorage: 'Store in cool, dry, ventilated location in original sealed container.',
          disposalNotes: 'Dispose in accordance with local environmental regulations.',
          status: 'Current',
          updatedAt: nowIso,
        };

    onCreateSds(newDoc);
    setSelectedId(newDoc.id);
    setEditingDoc(newDoc);
    setShowTemplateModal(false);
    onNotify(`Created ${ref} — customise details and click Save Changes.`);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;
    const updated: SdsDocument = {
      ...editingDoc,
      updatedAt: new Date().toISOString(),
    };
    onUpdateSds(updated);
    setEditingDoc(null);
    onNotify(`Saved Safety Data Sheet ${updated.referenceCode}.`);
  };

  const handleAttachManufacturerPdf = (
    targetDoc: SdsDocument,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      onNotify('Please upload the official manufacturer SDS as a PDF file.');
      return;
    }
    if (file.size > 4_000_000) {
      onNotify('Manufacturer SDS PDF must be under 4 MB for offline site caching.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      const nowIso = new Date().toISOString();
      const updated: SdsDocument = {
        ...targetDoc,
        manufacturerPdfName: file.name,
        manufacturerPdfDataUrl: dataUrl,
        manufacturerPdfUploadedAt: nowIso,
        updatedAt: nowIso,
      };
      onUpdateSds(updated);
      if (editingDoc && editingDoc.id === targetDoc.id) {
        setEditingDoc(updated);
      }
      onNotify(`Attached official manufacturer SDS PDF (${file.name}) for WHS Reg 330 compliance.`);
    };
    reader.readAsDataURL(file);
  };

  const handleArchiveSds = (doc: SdsDocument) => {
    const nowIso = new Date().toISOString();
    onUpdateSds({
      ...doc,
      status: 'Archived',
      archivedAt: nowIso,
      updatedAt: nowIso,
    });
    setEditingDoc(null);
    onNotify(`Soft-archived ${doc.referenceCode} to preserve hazardous chemical register history.`);
  };

  const signalColorClass = (word: SdsSignalWord) => {
    if (word === 'Danger') return 'text-red-700 font-semibold';
    if (word === 'Warning') return 'text-amber-700 font-semibold';
    return 'text-emerald-700 font-medium';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between no-print">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Hazardous Chemicals Register &amp; Safety Data Sheets (SDS)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Site chemical register summaries paired with official manufacturer 16-section Australian SDS PDF attachments (WHS Regs 330 &amp; 346).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowTemplateModal(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Add SDS from Template
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product, supplier, or storage zone..."
            className="w-full rounded-md border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:bg-white focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['All', 'Danger', 'Warning', 'Non-Hazardous'] as const).map((sig) => (
            <button
              key={sig}
              type="button"
              onClick={() => setSignalFilter(sig)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                signalFilter === sig ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {sig}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: SDS Register List */}
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden no-print">
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">
              Site Chemical Register ({filteredList.length})
            </span>
            <FlaskConical className="h-4 w-4 text-slate-400" />
          </div>
          {filteredList.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No Safety Data Sheets match your filter. Add one from the template library.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredList.map((doc) => {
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
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`font-mono ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                        {doc.referenceCode}
                      </span>
                      <span
                        className={
                          active
                            ? doc.signalWord === 'Danger'
                              ? 'text-red-300 font-semibold'
                              : 'text-amber-300 font-medium'
                            : signalColorClass(doc.signalWord)
                        }
                      >
                        {doc.signalWord}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium leading-snug">{doc.productName}</p>
                    <p className={`mt-1 text-xs truncate ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      {doc.manufacturer} · {doc.dgClass}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right: Digital Branded SDS Sheet or Editor */}
        <div className="xl:col-span-8">
          {!selectedDoc ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
              <p className="text-sm font-semibold text-slate-900">No Safety Data Sheet selected</p>
              <p className="mt-1 text-xs text-slate-500">
                Choose a product on the left or create a new SDS from a construction trade template.
              </p>
            </div>
          ) : editingDoc && editingDoc.id === selectedDoc.id ? (
            /* FULL USER EDITOR */
            <form
              onSubmit={handleSaveEdit}
              className="bg-white border border-slate-200 rounded-lg overflow-hidden"
            >
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Editing {editingDoc.referenceCode}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Update GHS classifications, storage quantities, PPE, and emergency procedures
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
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Product / Substance Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingDoc.productName}
                      onChange={(e) => setEditingDoc({ ...editingDoc, productName: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Manufacturer / Supplier *
                    </label>
                    <input
                      type="text"
                      required
                      value={editingDoc.manufacturer}
                      onChange={(e) => setEditingDoc({ ...editingDoc, manufacturer: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      GHS Signal Word
                    </label>
                    <select
                      value={editingDoc.signalWord}
                      onChange={(e) =>
                        setEditingDoc({
                          ...editingDoc,
                          signalWord: e.target.value as SdsSignalWord,
                        })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                    >
                      <option value="Danger">Danger</option>
                      <option value="Warning">Warning</option>
                      <option value="Non-Hazardous">Non-Hazardous</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Dangerous Goods Class / UN #
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editingDoc.dgClass}
                        onChange={(e) => setEditingDoc({ ...editingDoc, dgClass: e.target.value })}
                        placeholder="DG Class"
                        className="rounded-md border border-slate-300 px-2.5 py-2 text-xs focus:border-orange-600 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={editingDoc.unNumber}
                        onChange={(e) => setEditingDoc({ ...editingDoc, unNumber: e.target.value })}
                        placeholder="UN Number"
                        className="rounded-md border border-slate-300 px-2.5 py-2 text-xs font-mono focus:border-orange-600 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Site Storage Location
                    </label>
                    <input
                      type="text"
                      value={editingDoc.storageLocation}
                      onChange={(e) =>
                        setEditingDoc({ ...editingDoc, storageLocation: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Max Quantity on Site
                    </label>
                    <input
                      type="text"
                      value={editingDoc.maxQuantity}
                      onChange={(e) => setEditingDoc({ ...editingDoc, maxQuantity: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Supplier Phone
                    </label>
                    <input
                      type="text"
                      value={editingDoc.supplierPhone}
                      onChange={(e) =>
                        setEditingDoc({ ...editingDoc, supplierPhone: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      24hr Emergency / Poisons Info
                    </label>
                    <input
                      type="text"
                      value={editingDoc.emergencyPhone}
                      onChange={(e) =>
                        setEditingDoc({ ...editingDoc, emergencyPhone: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      SDS Issue Date
                    </label>
                    <input
                      type="date"
                      value={editingDoc.issueDate}
                      onChange={(e) => setEditingDoc({ ...editingDoc, issueDate: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      5-Year Expiry Date
                    </label>
                    <input
                      type="date"
                      value={editingDoc.expiryDate}
                      onChange={(e) => setEditingDoc({ ...editingDoc, expiryDate: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    GHS Hazard Statements (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={editingDoc.hazardStatements.join('\n')}
                    onChange={(e) =>
                      setEditingDoc({
                        ...editingDoc,
                        hazardStatements: e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Required PPE (comma separated)
                  </label>
                  <input
                    type="text"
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
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">First Aid — Eyes</label>
                    <textarea
                      rows={2}
                      value={editingDoc.firstAidEye}
                      onChange={(e) => setEditingDoc({ ...editingDoc, firstAidEye: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">First Aid — Skin</label>
                    <textarea
                      rows={2}
                      value={editingDoc.firstAidSkin}
                      onChange={(e) => setEditingDoc({ ...editingDoc, firstAidSkin: e.target.value })}
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">First Aid — Inhalation</label>
                    <textarea
                      rows={2}
                      value={editingDoc.firstAidInhalation}
                      onChange={(e) =>
                        setEditingDoc({ ...editingDoc, firstAidInhalation: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">First Aid — Ingestion</label>
                    <textarea
                      rows={2}
                      value={editingDoc.firstAidIngestion}
                      onChange={(e) =>
                        setEditingDoc({ ...editingDoc, firstAidIngestion: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Spill Containment</label>
                    <textarea
                      rows={2}
                      value={editingDoc.spillProcedure}
                      onChange={(e) =>
                        setEditingDoc({ ...editingDoc, spillProcedure: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Fire-Fighting Measures</label>
                    <textarea
                      rows={2}
                      value={editingDoc.fireProcedure}
                      onChange={(e) =>
                        setEditingDoc({ ...editingDoc, fireProcedure: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Handling & Storage</label>
                    <textarea
                      rows={2}
                      value={editingDoc.handlingStorage}
                      onChange={(e) =>
                        setEditingDoc({ ...editingDoc, handlingStorage: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Safe Disposal</label>
                    <textarea
                      rows={2}
                      value={editingDoc.disposalNotes}
                      onChange={(e) =>
                        setEditingDoc({ ...editingDoc, disposalNotes: e.target.value })
                      }
                      className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleArchiveSds(editingDoc)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-md"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Archive SDS (Retain History)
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
                      Save SDS Changes
                    </button>
                  </div>
                </div>
              </div>
            </form>
          ) : (
            /* DIGITAL BRANDED DOCUMENT VIEW */
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              {/* Action Toolbar */}
              <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 no-print">
                <span className="text-xs font-medium text-slate-600">
                  Digital & Printable Compliance Sheet
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingDoc(selectedDoc)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit SDS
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
                      const file = await exportSdsPdfAsync(selectedDoc, site, branding);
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

              {/* Branded Letterhead */}
              <DocumentHeaderBanner
                branding={branding}
                documentLabel="HAZARDOUS CHEMICAL REGISTER SUMMARY"
                referenceCode={selectedDoc.referenceCode}
              />

              {/* Statutory Official Manufacturer 16-Section SDS PDF Attachment Bar */}
              <div
                className={`px-6 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 no-print ${
                  selectedDoc.manufacturerPdfName
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-amber-50/80 border-amber-200'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {selectedDoc.manufacturerPdfName ? (
                    <FileText className="h-4 w-4 text-emerald-700 mt-0.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-700 mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {selectedDoc.manufacturerPdfName
                        ? `Official Manufacturer 16-Section SDS Attached: ${selectedDoc.manufacturerPdfName}`
                        : 'Official Manufacturer 16-Section SDS PDF Not Attached (WHS Reg 330)'}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      This register summary assists quick field lookup; Australian WHS law requires keeping the manufacturer&apos;s current (&lt;5 years) 16-section SDS accessible on site.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {selectedDoc.manufacturerPdfDataUrl && (
                    <a
                      href={selectedDoc.manufacturerPdfDataUrl}
                      download={selectedDoc.manufacturerPdfName || `${selectedDoc.referenceCode}-manufacturer-sds.pdf`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-md whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download Original PDF
                    </a>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer whitespace-nowrap">
                    <Upload className="h-3.5 w-3.5" />
                    {selectedDoc.manufacturerPdfName ? 'Replace PDF' : 'Attach Manufacturer PDF'}
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      onChange={(e) => handleAttachManufacturerPdf(selectedDoc, e)}
                    />
                  </label>
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                <div className="p-6">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className={signalColorClass(selectedDoc.signalWord)}>
                      Signal Word: {selectedDoc.signalWord}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{selectedDoc.dgClass}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">UN: {selectedDoc.unNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">Expires {formatDateShort(selectedDoc.expiryDate)}</span>
                  </div>
                  <h2 className="mt-1.5 text-xl font-bold text-slate-900">
                    {selectedDoc.productName}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Manufacturer / Supplier: <span className="font-medium text-slate-900">{selectedDoc.manufacturer}</span>
                  </p>

                  <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-xs">
                    <div>
                      <dt className="text-slate-500">Site Storage Location</dt>
                      <dd className="mt-0.5 font-medium text-slate-900">{selectedDoc.storageLocation}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Max Quantity Held on Site</dt>
                      <dd className="mt-0.5 font-medium text-slate-900">{selectedDoc.maxQuantity || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Supplier Technical Contact</dt>
                      <dd className="mt-0.5 font-mono text-slate-900">{selectedDoc.supplierPhone || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">24/7 Emergency & Poisons</dt>
                      <dd className="mt-0.5 font-semibold text-red-700">{selectedDoc.emergencyPhone}</dd>
                    </div>
                  </dl>
                </div>

                {/* Hazards & PPE */}
                <div className="p-6 space-y-4">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-700">GHS Hazard Statements</h3>
                    <ul className="mt-1.5 space-y-1 text-sm text-slate-800 list-disc pl-4">
                      {selectedDoc.hazardStatements.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-slate-700">Mandatory PPE</h3>
                    <p className="mt-1 text-sm text-slate-800">
                      {selectedDoc.requiredPpe.join(' · ')}
                    </p>
                  </div>
                </div>

                {/* First Aid Matrix */}
                <div className="p-6">
                  <h3 className="text-sm font-semibold text-slate-900 mb-3">First Aid Measures</h3>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-3.5 bg-slate-50 rounded-md border border-slate-200">
                      <dt className="font-semibold text-slate-900">Eye Contact</dt>
                      <dd className="mt-1 text-slate-700 leading-relaxed">{selectedDoc.firstAidEye}</dd>
                    </div>
                    <div className="p-3.5 bg-slate-50 rounded-md border border-slate-200">
                      <dt className="font-semibold text-slate-900">Skin Contact</dt>
                      <dd className="mt-1 text-slate-700 leading-relaxed">{selectedDoc.firstAidSkin}</dd>
                    </div>
                    <div className="p-3.5 bg-slate-50 rounded-md border border-slate-200">
                      <dt className="font-semibold text-slate-900">Inhalation</dt>
                      <dd className="mt-1 text-slate-700 leading-relaxed">{selectedDoc.firstAidInhalation}</dd>
                    </div>
                    <div className="p-3.5 bg-slate-50 rounded-md border border-slate-200">
                      <dt className="font-semibold text-slate-900">Ingestion</dt>
                      <dd className="mt-1 text-slate-700 leading-relaxed">{selectedDoc.firstAidIngestion}</dd>
                    </div>
                  </dl>
                </div>

                {/* Spill, Fire, Handling & Disposal */}
                <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
                  <div>
                    <h3 className="font-semibold text-slate-900">Spill & Accidental Release</h3>
                    <p className="mt-1 text-slate-700 leading-relaxed">{selectedDoc.spillProcedure}</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">Fire-Fighting Measures</h3>
                    <p className="mt-1 text-slate-700 leading-relaxed">{selectedDoc.fireProcedure}</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">Safe Handling & Storage</h3>
                    <p className="mt-1 text-slate-700 leading-relaxed">{selectedDoc.handlingStorage}</p>
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">Waste Disposal</h3>
                    <p className="mt-1 text-slate-700 leading-relaxed">{selectedDoc.disposalNotes}</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Template Picker Modal */}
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
                  Create Site Safety Data Sheet from Template
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select a pre-filled construction substance template or start blank — every field is fully editable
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
              {SDS_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => createFromTemplate(tpl)}
                  className="text-left p-4 rounded-lg border border-slate-200 hover:border-orange-600 hover:bg-orange-50/30 transition-colors flex flex-col justify-between gap-2"
                >
                  <div>
                    <p className="text-xs text-slate-500">
                      {tpl.category} ·{' '}
                      <span className={signalColorClass(tpl.defaults.signalWord)}>
                        {tpl.defaults.signalWord}
                      </span>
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
                  <p className="text-xs text-slate-500">Custom Entry</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">Blank Safety Data Sheet</p>
                  <p className="mt-1 text-xs text-slate-600">
                    Start from a clean 16-section summary sheet for any site chemical or trade product.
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
          documentTitle={selectedDoc.productName}
          referenceCode={selectedDoc.referenceCode}
          defaultSubject={`Site Safety Data Sheet — ${selectedDoc.productName} (${selectedDoc.referenceCode})`}
          defaultBody={`Hi,\n\nPlease find attached the Site Safety Data Sheet (${selectedDoc.referenceCode}) for ${selectedDoc.productName} used on ${site.name}.\n\nSignal Word: ${selectedDoc.signalWord}\nDG Class: ${selectedDoc.dgClass}\nSite Storage: ${selectedDoc.storageLocation}\n\nRegards,\n${branding.safetyContact}\n${branding.companyName}`}
          onGeneratePdf={() => exportSdsPdfAsync(selectedDoc, site, branding)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
