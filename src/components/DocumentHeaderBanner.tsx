import React from 'react';
import { CompanyBranding } from '../types/ohs';

interface DocumentHeaderBannerProps {
  branding: CompanyBranding;
  documentLabel: string;
  referenceCode: string;
}

export const DocumentHeaderBanner: React.FC<DocumentHeaderBannerProps> = ({
  branding,
  documentLabel,
  referenceCode,
}) => {
  const accent = branding.accentColor || '#C2410C';
  const infoLine = [branding.abnOrLicense, branding.phone, branding.email]
    .filter(Boolean)
    .join(' · ');

  if (branding.headerStyle === 'banded') {
    return (
      <div
        className="px-6 py-5 text-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        style={{ backgroundColor: accent }}
      >
        <div className="flex items-center gap-4 min-w-0">
          {branding.logoDataUrl && (
            <div className="h-12 w-12 rounded-md bg-white p-1.5 flex items-center justify-center shrink-0">
              <img
                src={branding.logoDataUrl}
                alt={`${branding.companyName} logo`}
                className="max-h-full max-w-full object-contain"
              />
            </div>
          )}
          <div className="min-w-0">
            <p className="font-display font-bold text-base leading-tight truncate">
              {branding.companyName}
            </p>
            {infoLine && <p className="text-xs text-white/90 mt-0.5 truncate">{infoLine}</p>}
            {branding.address && (
              <p className="text-[11px] text-white/80 truncate">{branding.address}</p>
            )}
          </div>
        </div>
        <div className="sm:text-right shrink-0">
          <p className="text-xs font-semibold tracking-wide">{documentLabel}</p>
          <p className="font-mono text-xs text-white/90 mt-0.5">{referenceCode}</p>
        </div>
      </div>
    );
  }

  if (branding.headerStyle === 'split') {
    return (
      <div className="px-6 py-5 bg-white border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {branding.logoDataUrl && (
            <img
              src={branding.logoDataUrl}
              alt={`${branding.companyName} logo`}
              className="h-12 w-12 rounded object-contain border border-slate-200 p-1 shrink-0"
            />
          )}
          <div className="min-w-0">
            <p className="font-display font-bold text-base text-slate-900 leading-tight truncate">
              {branding.companyName}
            </p>
            {infoLine && <p className="text-xs text-slate-600 mt-0.5 truncate">{infoLine}</p>}
            {branding.address && (
              <p className="text-[11px] text-slate-500 truncate">{branding.address}</p>
            )}
          </div>
        </div>
        <div
          className="px-4 py-2.5 rounded-md text-white sm:text-right shrink-0"
          style={{ backgroundColor: accent }}
        >
          <p className="text-xs font-semibold">{documentLabel}</p>
          <p className="font-mono text-xs text-white/90 mt-0.5">{referenceCode}</p>
        </div>
      </div>
    );
  }

  // Minimal hairline header
  return (
    <div
      className="px-6 py-5 bg-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b-2"
      style={{ borderBottomColor: accent }}
    >
      <div className="flex items-center gap-4 min-w-0">
        {branding.logoDataUrl && (
          <img
            src={branding.logoDataUrl}
            alt={`${branding.companyName} logo`}
            className="h-12 w-12 rounded object-contain shrink-0"
          />
        )}
        <div className="min-w-0">
          <p className="font-display font-bold text-base text-slate-900 leading-tight truncate">
            {branding.companyName}
          </p>
          {infoLine && <p className="text-xs text-slate-600 mt-0.5 truncate">{infoLine}</p>}
          {branding.address && (
            <p className="text-[11px] text-slate-500 truncate">{branding.address}</p>
          )}
        </div>
      </div>
      <div className="sm:text-right shrink-0">
        <p className="text-xs font-bold" style={{ color: accent }}>
          {documentLabel}
        </p>
        <p className="font-mono text-xs text-slate-600 mt-0.5">{referenceCode}</p>
      </div>
    </div>
  );
};
