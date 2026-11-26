import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  Printer,
  QrCode,
  Smartphone,
  X,
} from 'lucide-react';
import { CompanyBranding, Site } from '../types/ohs';
import { exportGateQrPosterPdfAsync } from '../utils/pdfLoader';

export type QrTargetMode = 'mobile-signon' | 'induction';

export function buildSiteQrUrl(site: Site, targetMode: QrTargetMode = 'mobile-signon'): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://siteguard.ohs';
  const pathname =
    typeof window !== 'undefined' && window.location.pathname ? window.location.pathname : '/';
  const url = new URL(pathname, origin);
  url.searchParams.set('mode', targetMode);
  url.searchParams.set('site', site.id);
  url.searchParams.set('code', site.projectCode);
  return url.toString();
}

interface SiteQrCodeModalProps {
  sites: Site[];
  initialSiteId: string;
  branding: CompanyBranding;
  onClose: () => void;
  onPreviewMobileSignOn: (siteId: string, mode: QrTargetMode) => void;
  onNotify: (message: string) => void;
}

export const SiteQrCodeModal: React.FC<SiteQrCodeModalProps> = ({
  sites,
  initialSiteId,
  branding,
  onClose,
  onPreviewMobileSignOn,
  onNotify,
}) => {
  const [selectedSiteId, setSelectedSiteId] = useState(initialSiteId);
  const [targetMode, setTargetMode] = useState<QrTargetMode>('mobile-signon');
  const [gateLabel, setGateLabel] = useState('Main Site Entry Gate');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const selectedSite = useMemo(
    () => sites.find((s) => s.id === selectedSiteId) ?? sites[0],
    [sites, selectedSiteId]
  );

  const targetUrl = useMemo(
    () => buildSiteQrUrl(selectedSite, targetMode),
    [selectedSite, targetMode]
  );

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(targetUrl, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 640,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [targetUrl]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      onNotify(`Copied ${selectedSite.projectCode} mobile link to clipboard.`);
    } catch {
      onNotify('Unable to copy automatically. Copy the link directly from the field.');
    }
  };

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `siteguard-qr-${selectedSite.projectCode}-${targetMode}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onNotify(`Downloaded QR code PNG for ${selectedSite.name}.`);
  };

  const handleDownloadPosterPdf = async () => {
    if (!qrDataUrl) return;
    try {
      await exportGateQrPosterPdfAsync({
        site: selectedSite,
        branding,
        targetUrl,
        targetMode,
        gateLabel,
        qrDataUrl,
      });
      onNotify(`Downloaded printable A4 Gate Poster PDF for ${selectedSite.name}.`);
    } catch {
      onNotify('Could not generate Gate Poster PDF right now.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="site-qr-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <QrCode className="h-5 w-5 text-orange-700 shrink-0" />
            <div className="min-w-0">
              <h2 id="site-qr-modal-title" className="text-base font-semibold text-slate-900 truncate">
                Site QR Code Generator &amp; Gate Poster
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Generate scannable QR codes so workers open each site&apos;s sign-on page on mobile
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR generator"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body: Left Controls, Right Printable Poster Preview */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Configuration Controls */}
          <div className="lg:col-span-5 space-y-4 no-print">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Select Job Site
              </label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <select
                  value={selectedSite.id}
                  onChange={(e) => setSelectedSiteId(e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-2 text-sm font-medium text-slate-900 focus:border-orange-600 focus:outline-none"
                >
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.projectCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                QR Destination Page
              </label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 border border-slate-200 rounded-md">
                <button
                  type="button"
                  onClick={() => setTargetMode('mobile-signon')}
                  className={`py-2 px-2.5 text-xs font-medium rounded transition-colors ${
                    targetMode === 'mobile-signon'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Daily Sign-On
                </button>
                <button
                  type="button"
                  onClick={() => setTargetMode('induction')}
                  className={`py-2 px-2.5 text-xs font-medium rounded transition-colors ${
                    targetMode === 'induction'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Site Induction
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Gate / Poster Location Label
              </label>
              <input
                type="text"
                value={gateLabel}
                onChange={(e) => setGateLabel(e.target.value)}
                placeholder="e.g. Main Entry Gate, Loading Dock B"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Direct Site Sign-On Link
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={targetUrl}
                  className="flex-1 min-w-0 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-mono text-slate-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="pt-2 space-y-2">
              <button
                type="button"
                onClick={handleDownloadPosterPdf}
                disabled={!qrDataUrl}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 disabled:bg-slate-300 rounded-md"
              >
                <FileDown className="h-4 w-4" />
                Download Printable A4 Gate Poster (PDF)
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  disabled={!qrDataUrl}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  <Download className="h-3.5 w-3.5" />
                  QR PNG
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Poster
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPreviewMobileSignOn(selectedSite.id, targetMode);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md"
              >
                <Smartphone className="h-3.5 w-3.5 text-orange-700" />
                Preview Mobile Sign-On Experience
                <ExternalLink className="h-3 w-3 text-slate-500" />
              </button>
            </div>
          </div>

          {/* Printable Gate Poster Preview */}
          <div className="lg:col-span-7">
            <div className="border border-slate-300 rounded-lg overflow-hidden bg-white shadow-xs">
              <div
                className="px-6 py-4 text-white text-center"
                style={{ backgroundColor: branding.accentColor || '#C2410C' }}
              >
                <div className="text-xs font-semibold tracking-wider uppercase text-white/90">
                  {branding.companyName}
                </div>
                <div className="text-lg font-bold tracking-tight mt-0.5">
                  {targetMode === 'mobile-signon'
                    ? 'SCAN TO SIGN ON TO SITE'
                    : 'SCAN FOR DIGITAL SITE INDUCTION'}
                </div>
                {gateLabel.trim() && (
                  <div className="text-[11px] text-white/85 mt-0.5">{gateLabel.trim()}</div>
                )}
              </div>

              <div className="p-6 text-center space-y-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{selectedSite.name}</h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    <span className="font-mono font-semibold text-slate-800">
                      {selectedSite.projectCode}
                    </span>{' '}
                    &middot; {selectedSite.address}
                  </p>
                </div>

                <div className="inline-flex items-center justify-center p-4 bg-white border-2 border-slate-200 rounded-lg">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR Code for ${selectedSite.name}`}
                      className="h-52 w-52 object-contain"
                    />
                  ) : (
                    <div className="h-52 w-52 flex items-center justify-center text-xs text-slate-400">
                      Generating QR code...
                    </div>
                  )}
                </div>

                <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                  {targetMode === 'mobile-signon'
                    ? 'Point your smartphone camera at the QR code to sign in on arrival and sign out when departing the site.'
                    : 'Scan with your smartphone camera to complete mandatory site safety briefings and sign digitally.'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left p-3.5 rounded-md bg-slate-50 border border-slate-200 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-500 block">Assembly Point</span>
                    <span className="font-semibold text-slate-900">
                      {selectedSite.emergencyPlan.assemblyPoint}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">First Aid &amp; Emergency</span>
                    <span className="font-semibold text-slate-900">
                      {selectedSite.emergencyPlan.firstAidOfficer} ({selectedSite.emergencyPlan.firstAidPhone})
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
