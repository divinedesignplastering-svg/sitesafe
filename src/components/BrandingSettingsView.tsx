import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Database,
  Download,
  FileUp,
  Palette,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { DEFAULT_BRANDING, DEFAULT_PLACEHOLDER_LOGO_URL } from '../data/seedData';
import { CompanyBranding, HeaderDesignStyle, OhsStore } from '../types/ohs';
import { compressImageFile, validateWorkspaceBackup } from '../utils/ohsHelpers';
import { DocumentHeaderBanner } from './DocumentHeaderBanner';

const ACCENT_PRESETS = [
  { label: 'Safety Amber', hex: '#C2410C' },
  { label: 'Charcoal Slate', hex: '#0F172A' },
  { label: 'Industrial Navy', hex: '#1E3A8A' },
  { label: 'Forest Safety', hex: '#166534' },
  { label: 'Steel Teal', hex: '#0F766E' },
  { label: 'Alert Crimson', hex: '#991B1B' },
];

const HEADER_STYLES: Array<{
  id: HeaderDesignStyle;
  title: string;
  description: string;
}> = [
  {
    id: 'banded',
    title: 'Full-Width Brand Band',
    description: 'High-contrast solid header bar with white typography and crisp logo lockup.',
  },
  {
    id: 'split',
    title: 'Executive Split Block',
    description: 'Clean white company letterhead paired with an accented document title block.',
  },
  {
    id: 'minimal',
    title: 'Minimal Editorial Hairline',
    description: 'Ultra-clean print-economical layout with an accented bottom divider rule.',
  },
];

interface BrandingSettingsViewProps {
  branding: CompanyBranding;
  recordSummary?: {
    sites: number;
    incidents: number;
    hazards: number;
    swms: number;
    inductions: number;
  };
  onSaveBranding: (branding: CompanyBranding) => void;
  onExportBackup?: () => void;
  onRestoreBackup?: (store: OhsStore) => void;
  onStartCleanWorkspace?: () => void;
  onRestoreDemoData?: () => void;
  onNotify: (message: string) => void;
}

export const BrandingSettingsView: React.FC<BrandingSettingsViewProps> = ({
  branding,
  recordSummary,
  onSaveBranding,
  onExportBackup,
  onRestoreBackup,
  onStartCleanWorkspace,
  onRestoreDemoData,
  onNotify,
}) => {
  const [draft, setDraft] = useState<CompanyBranding>(branding);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'clean' | 'demo' | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(branding);
  }, [branding]);

  const handleLogoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) {
      setLogoError('Please upload an image file (PNG, JPG, WebP, or SVG).');
      return;
    }
    setLogoError(null);
    try {
      if (file.type === 'image/png' && file.size <= 300 * 1024) {
        // Preserve PNG transparency when safely under 300KB for local & cloud sync
        const reader = new FileReader();
        reader.onload = () => {
          setDraft((prev) => ({ ...prev, logoDataUrl: String(reader.result || '') }));
        };
        reader.readAsDataURL(file);
      } else {
        const { dataUrl } = await compressImageFile(file, 600, 0.88);
        setDraft((prev) => ({ ...prev, logoDataUrl: dataUrl }));
      }
    } catch {
      setLogoError('Failed to load logo image. Please try another file.');
    }
  };

  const handleBackupImport = async (files: FileList | null) => {
    if (!files || files.length === 0 || !onRestoreBackup) return;
    const file = files[0];
    setBackupError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = validateWorkspaceBackup(parsed, DEFAULT_BRANDING);
      if (!validated) {
        setBackupError(
          'This file is not a valid SiteGuard OHS workspace backup (missing sites or emergency plan structure).'
        );
        return;
      }
      onRestoreBackup(validated);
      setConfirmAction(null);
      onNotify(`Restored workspace backup (${validated.sites.length} site${validated.sites.length === 1 ? '' : 's'}).`);
    } catch {
      setBackupError('Could not parse JSON backup file. Please select an exported .json backup.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveBranding(draft);
    onNotify('Business logo, company details, and PDF design saved.');
  };

  const handleReset = () => {
    setDraft(DEFAULT_BRANDING);
    onSaveBranding(DEFAULT_BRANDING);
    onNotify('Restored default business branding.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Business Branding & PDF Document Design
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Add your company logo, ABN/licence details, and visual layout style. Changes apply automatically across all digital previews, printouts, and emailed PDFs.
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap self-start sm:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Defaults
        </button>
      </div>

      {/* Live Branded Document Header Preview */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">
            Live PDF & Print Header Preview
          </span>
          <span className="text-xs text-slate-500">
            Applies to SWMS · Safety Data Sheets · Pre-Start Assessments · Incident Reports
          </span>
        </div>
        <DocumentHeaderBanner
          branding={draft}
          documentLabel="SAFE WORK METHOD STATEMENT"
          referenceCode="SWMS-2026-004"
        />
        <div className="px-6 py-3 bg-slate-50/60 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            {draft.companyName} · {draft.footerNote}
          </span>
          <span className="font-mono">Page 1 of 2</span>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Logo & Business Information */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Business Identity & Logo</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Printed in the letterhead of every exported WHS compliance document
            </p>
          </div>

          {/* Logo Uploader */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-slate-200">
            <div className="h-20 w-20 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
              {draft.logoDataUrl ? (
                <img
                  src={draft.logoDataUrl}
                  alt="Uploaded company logo"
                  className="max-h-full max-w-full object-contain p-1.5"
                />
              ) : (
                <span className="text-xs font-medium text-slate-400">No Logo</span>
              )}
            </div>
            <div className="space-y-2 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    void handleLogoUpload(e.target.files);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {draft.logoDataUrl ? 'Replace Business Logo' : 'Upload Business Logo'}
                </button>
                {draft.logoDataUrl !== DEFAULT_PLACEHOLDER_LOGO_URL && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...draft, logoDataUrl: DEFAULT_PLACEHOLDER_LOGO_URL };
                      setDraft(next);
                      onSaveBranding(next);
                      onNotify('Applied professional SiteGuard placeholder logo to header and documents.');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-orange-800 bg-orange-50 border border-orange-200 hover:bg-orange-100 rounded-md whitespace-nowrap"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    Use SiteGuard Logo
                  </button>
                )}
                {draft.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, logoDataUrl: null }))}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-slate-300 hover:bg-red-50 rounded-md whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Displays in the application header, mobile QR sign-on screen, and compliance letterheads. Upload a PNG/JPG or use the generated SiteGuard emblem.
              </p>
              {logoError && <p className="text-xs font-medium text-red-700">{logoError}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Business / Legal Name *
              </label>
              <input
                type="text"
                required
                value={draft.companyName}
                onChange={(e) => setDraft({ ...draft, companyName: e.target.value })}
                placeholder="e.g. Divine Design Plastering Pty Ltd"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ABN / ACN / Contractor Licence
              </label>
              <input
                type="text"
                value={draft.abnOrLicense}
                onChange={(e) => setDraft({ ...draft, abnOrLicense: e.target.value })}
                placeholder="ABN 00 000 000 000 · Lic #123456C"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                type="text"
                value={draft.phone}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Business Email</label>
              <input
                type="email"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Website</label>
              <input
                type="text"
                value={draft.website}
                onChange={(e) => setDraft({ ...draft, website: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default WHS / Safety Contact
              </label>
              <input
                type="text"
                value={draft.safetyContact}
                onChange={(e) => setDraft({ ...draft, safetyContact: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Business Address</label>
            <input
              type="text"
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              PDF Compliance Footer Note
            </label>
            <input
              type="text"
              value={draft.footerNote}
              onChange={(e) => setDraft({ ...draft, footerNote: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
            />
          </div>
        </section>

        {/* Right: Document Design & Accent Styling */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-slate-500" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Document Layout & Colour</h2>
              <p className="text-xs text-slate-500">
                Customise how your SWMS, SDS, and Pre-Start sheets look when exported
              </p>
            </div>
          </div>

          {/* Header Style Selector */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700">Header Design Style</label>
            {HEADER_STYLES.map((style) => {
              const selected = draft.headerStyle === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => setDraft({ ...draft, headerStyle: style.id })}
                  className={`w-full text-left p-3.5 rounded-md border transition-colors ${
                    selected
                      ? 'border-slate-900 bg-slate-50'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900">{style.title}</span>
                    {selected && <Check className="h-4 w-4 text-slate-900 shrink-0" />}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{style.description}</p>
                </button>
              );
            })}
          </div>

          {/* Accent Color Selector */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700">Brand Accent Colour</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ACCENT_PRESETS.map((preset) => {
                const active = draft.accentColor.toLowerCase() === preset.hex.toLowerCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => setDraft({ ...draft, accentColor: preset.hex })}
                    className={`flex items-center gap-2 p-2 rounded-md border text-xs font-medium transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-50 text-slate-900'
                        : 'border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-xs shrink-0 border border-black/10"
                      style={{ backgroundColor: preset.hex }}
                    />
                    <span className="truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 pt-2">
              <label htmlFor="custom-accent-color" className="text-xs text-slate-600">
                Custom Hex:
              </label>
              <input
                id="custom-accent-color"
                type="color"
                value={draft.accentColor}
                onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })}
                className="h-8 w-10 rounded border border-slate-300 cursor-pointer bg-white p-0.5"
              />
              <input
                type="text"
                value={draft.accentColor}
                onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })}
                className="w-28 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono uppercase text-slate-900"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md transition-colors"
            >
              <Save className="h-4 w-4" />
              Save Branding & Document Design
            </button>
          </div>
        </section>
      </form>

      {/* Workspace Data Portability & Environment Management */}
      {(onExportBackup || onRestoreBackup || onStartCleanWorkspace || onRestoreDemoData) && (
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
            <div className="flex items-start gap-2.5">
              <Database className="h-4 w-4 text-slate-500 mt-0.5 shrink-0" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Workspace Backup & Production Onboarding
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Archive compliance registers for statutory 5-year retention, restore a previous backup, or clear sample data when onboarding a live business.
                </p>
              </div>
            </div>
            {recordSummary && (
              <div className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                {recordSummary.sites} sites · {recordSummary.incidents} incidents · {recordSummary.hazards} hazards · {recordSummary.swms} SWMS · {recordSummary.inductions} inductions
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Export / Restore Backup */}
            <div className="p-4 rounded-md border border-slate-200 bg-slate-50/60 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Full Workspace Backup & Restore
                </h3>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Download a portable JSON snapshot of all sites, SWMS, SDS, incidents, hazards, inductions, and branding, or restore from a saved archive.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onExportBackup && (
                  <button
                    type="button"
                    onClick={onExportBackup}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export Backup (JSON)
                  </button>
                )}
                {onRestoreBackup && (
                  <>
                    <input
                      ref={backupInputRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={(e) => {
                        void handleBackupImport(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => backupInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                    >
                      <FileUp className="h-3.5 w-3.5" />
                      Restore Backup
                    </button>
                  </>
                )}
              </div>
              {backupError && <p className="text-xs font-medium text-red-700">{backupError}</p>}
            </div>

            {/* Clean Slate vs Demo Data */}
            <div className="p-4 rounded-md border border-slate-200 bg-slate-50/60 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Live Production Mode vs Sales Demo Data
                </h3>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  Clear sample sites and records while keeping your company logo and branding, or reload demo data for client walkthroughs.
                </p>
              </div>

              {confirmAction === null ? (
                <div className="flex flex-wrap items-center gap-2">
                  {onStartCleanWorkspace && (
                    <button
                      type="button"
                      onClick={() => setConfirmAction('clean')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-orange-800 bg-white border border-orange-300 hover:bg-orange-50 rounded-md whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Start Clean Workspace
                    </button>
                  )}
                  {onRestoreDemoData && (
                    <button
                      type="button"
                      onClick={() => setConfirmAction('demo')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reload Demo Data
                    </button>
                  )}
                </div>
              ) : (
                <div className="p-3 rounded-md bg-white border border-amber-300 space-y-2.5">
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {confirmAction === 'clean'
                      ? 'This will remove all current sample sites and records from this browser while preserving your company branding. Export a JSON backup first if you need to keep existing records.'
                      : 'This will replace local workspace records with the default Australian construction demo sites and compliance records.'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (confirmAction === 'clean') {
                          onStartCleanWorkspace?.();
                        } else {
                          onRestoreDemoData?.();
                        }
                        setConfirmAction(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-red-700 hover:bg-red-800 rounded-md"
                    >
                      Confirm {confirmAction === 'clean' ? 'Clean Start' : 'Reload Demo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmAction(null)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
