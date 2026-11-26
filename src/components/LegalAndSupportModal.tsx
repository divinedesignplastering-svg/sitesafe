import React, { useEffect, useState } from 'react';
import { BookOpen, FileText, Mail, ShieldCheck, X } from 'lucide-react';
import { PCBU_WHS_DISCLAIMER, PRIVACY_COLLECTION_NOTICE } from '../utils/whsCompliance';

export type LegalModalTab = 'terms' | 'privacy' | 'support';

interface LegalAndSupportModalProps {
  open: boolean;
  initialTab: LegalModalTab;
  companyName: string;
  supportEmail?: string;
  onClose: () => void;
}

export const LegalAndSupportModal: React.FC<LegalAndSupportModalProps> = ({
  open,
  initialTab,
  companyName,
  supportEmail = 'support@siteguardohs.com.au',
  onClose,
}) => {
  const [tab, setTab] = useState<LegalModalTab>(initialTab);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Australian WHS Compliance &amp; Legal</p>
            <h2 id="legal-modal-title" className="text-base font-semibold text-slate-900 mt-0.5">
              {tab === 'terms'
                ? 'Terms of Service (Australia)'
                : tab === 'privacy'
                ? 'Privacy Policy (Privacy Act 1988 — APPs)'
                : 'Help, Onboarding & Support'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal and support dialog"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 pt-3 pb-3 border-b border-slate-200 bg-slate-50 flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab('terms')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'terms'
                ? 'bg-white text-slate-900 border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Terms of Service
          </button>
          <button
            type="button"
            onClick={() => setTab('privacy')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'privacy'
                ? 'bg-white text-slate-900 border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            APP 1 Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => setTab('support')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              tab === 'support'
                ? 'bg-white text-slate-900 border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Help &amp; Support
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-xs text-slate-700 leading-relaxed">
          {tab === 'terms' && (
            <>
              <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 text-slate-700">
                <p className="font-semibold text-slate-900 mb-1">1. PCBU Statutory Responsibility</p>
                <p>{PCBU_WHS_DISCLAIMER}</p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">2. Subscription, Billing &amp; GST</h3>
                <p>
                  All published subscription fees are denominated in Australian Dollars (AUD) and are
                  billed monthly or annually via Stripe Checkout. Tax invoices displaying GST details
                  are available inside the Stripe Customer Billing Portal. Subscriptions renew
                  automatically unless cancelled prior to the renewal date.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  3. Customer Data Ownership &amp; 5-Year WHS Retention Exports
                </h3>
                <p>
                  {companyName || 'Your organisation'} retains full ownership of all SWMS, SDS
                  registers, incident investigations, induction records, and worker sign-on logs
                  recorded in SiteGuard OHS. You may export a complete portable JSON compliance
                  archive or branded PDFs at any time to meet statutory 2-year (SWMS) and 5-year
                  (notifiable incident) WHS retention duties.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  4. Australian Consumer Law &amp; Acceptable Use
                </h3>
                <p>
                  Nothing in these terms excludes non-excludable guarantees under the Australian
                  Consumer Law (Schedule 2 of the Competition and Consumer Act 2010 (Cth)). Account
                  holders must maintain accurate role permissions and protect worker credentials
                  uploaded to their workspace.
                </p>
              </div>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200">
                <p className="font-semibold text-slate-900 mb-1">
                  APP 5 Worker Collection Notice (Displayed at Sign-On &amp; Induction)
                </p>
                <p>{PRIVACY_COLLECTION_NOTICE}</p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  1. Types of Personal Information Collected (APP 1 &amp; APP 3)
                </h3>
                <p>
                  SiteGuard OHS stores work-related compliance records supplied by account holders
                  and inducted workers, including full name, trade/employer, mobile number,
                  emergency contact details, White Card/high-risk work licence numbers and expiry
                  dates, optional induction photographs, and digital signatures bound with SHA-256
                  timestamps.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  2. Security, Tenant Isolation &amp; Privacy-Protected Sign-Out (APP 11)
                </h3>
                <p>
                  Each subscribing business operates inside an isolated cloud workspace governed by
                  authenticated Firestore security rules so third parties cannot inspect another
                  organisation&apos;s worker data. On-site mobile QR sign-out hides the active muster
                  roll until a worker enters at least 3 characters of their own name or induction
                  number.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  3. Access, Correction &amp; Privacy Enquiries (APP 12 &amp; APP 13)
                </h3>
                <p>
                  Workers seeking access to or correction of their induction or sign-on records
                  should contact their site supervisor or HR officer directly. Platform privacy
                  enquiries may be directed to{' '}
                  <span className="font-mono text-slate-900">{supportEmail}</span>.
                </p>
              </div>
            </>
          )}

          {tab === 'support' && (
            <>
              <div>
                <h3 className="font-semibold text-slate-900 mb-1">
                  Quick-Start Checklist for Commercial Deployment
                </h3>
                <ol className="list-decimal pl-5 space-y-1.5 text-slate-700">
                  <li>
                    Complete <strong>Company Onboarding</strong> or open{' '}
                    <strong>Branding &amp; PDF Design</strong> to upload your company logo, ABN,
                    and letterhead style.
                  </li>
                  <li>
                    Set each job site&apos;s <strong>Australian State/Territory</strong> so
                    SafeWork/WorkSafe hotlines and statutory citations appear on every PDF.
                  </li>
                  <li>
                    Print the <strong>Site QR Sign-On Poster</strong> and the{' '}
                    <strong>Emergency Plan &amp; Active Hazard Summary PDF</strong> for the site
                    shed noticeboard.
                  </li>
                  <li>
                    Invite your Site Supervisors and HR Auditors from{' '}
                    <strong>Plan, Billing &amp; Team</strong>, and export periodic JSON backups for
                    long-term WHS archiving.
                  </li>
                </ol>
              </div>

              <div className="p-4 rounded-md border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">Need Commercial Onboarding Help?</p>
                  <p className="text-slate-600 mt-0.5">
                    Business hours support (Mon–Fri, 7:00 AM–5:00 PM AEST) · Release v1.0 Commercial
                  </p>
                </div>
                <a
                  href={`mailto:${supportEmail}?subject=${encodeURIComponent('SiteGuard OHS Support Enquiry')}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap self-start sm:self-auto"
                >
                  <Mail className="h-3.5 w-3.5" />
                  {supportEmail}
                </a>
              </div>
            </>
          )}
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
