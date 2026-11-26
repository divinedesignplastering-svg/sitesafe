import React, { useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  ClipboardCheck,
  FileSpreadsheet,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { BillingCycle, PlanTierId } from '../types/ohs';
import { COMMERCIAL_PLANS, PAID_PLAN_ORDER, formatAudPrice } from '../utils/subscriptionPlans';
import { PCBU_WHS_DISCLAIMER } from '../utils/whsCompliance';
import { LegalModalTab } from './LegalAndSupportModal';

interface LandingPageViewProps {
  isAuthenticated: boolean;
  onStartTrial: (selectedPlan?: PlanTierId, cycle?: BillingCycle) => void;
  onExploreDemo: () => void;
  onSignIn: () => void;
  onOpenLegal: (tab: LegalModalTab) => void;
}

export const LandingPageView: React.FC<LandingPageViewProps> = ({
  isAuthenticated,
  onStartTrial,
  onExploreDemo,
  onSignIn,
  onOpenLegal,
}) => {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('annual');

  const mechanisms = [
    {
      icon: FileSpreadsheet,
      goal: 'Pass Principal Contractor Pre-Qualification',
      mechanism: 'Versioned SWMS + WHS Reg 299(2)(c) Monitoring + SHA-256 Sign-Offs',
      outcome:
        'Generate branded, audit-ready SWMS PDFs with revision logs, 2-year retention locks, and tamper-evident digital worker signatures in minutes.',
    },
    {
      icon: QrCode,
      goal: 'Eliminate Paper Sign-In Sheets on Job Sites',
      mechanism: 'Site-Specific QR Codes + Privacy-Protected APP 5/11 Sign-Out',
      outcome:
        'Subcontractors scan at the gate from any phone, acknowledge the APP 5 privacy notice, and sign out safely without viewing other workers’ PII.',
    },
    {
      icon: ClipboardCheck,
      goal: 'Stop Chasing Expired White Cards & Licences',
      mechanism: 'Automated 30-Day Expiry Radar + Pre-Start Plant & Site Checklists',
      outcome:
        'Flag expired credentials and failed plant items before work starts, converting failed checks into tracked corrective actions automatically.',
    },
    {
      icon: ShieldCheck,
      goal: 'Stay Ready for SafeWork & WorkSafe Inspections',
      mechanism: '8-State Statutory Profiles + Notifiable Incident 5-Year Locks + HR Audit',
      outcome:
        'Switch jurisdiction across NSW, VIC, QLD, WA, SA, TAS, ACT, and NT with automatic regulator hotlines, scene-preservation checklists, and HR sign-off.',
    },
  ];

  const comparisonRows: Array<{
    label: string;
    starter: string;
    contractor: string;
    builder: string;
  }> = [
    { label: 'Active Job Sites', starter: 'Up to 2 sites', contractor: 'Up to 10 sites', builder: 'Unlimited sites' },
    { label: 'Supervisor & HR Seats', starter: '5 users', contractor: '25 users', builder: '100 users' },
    {
      label: 'All 8 Australian WHS Jurisdictions',
      starter: 'Included',
      contractor: 'Included',
      builder: 'Included',
    },
    {
      label: 'Branded SWMS, SDS, Incident & Emergency PDFs',
      starter: 'Unlimited exports',
      contractor: 'Unlimited exports',
      builder: 'Unlimited exports',
    },
    {
      label: 'Remote HR Compliance Audit Hub',
      starter: 'Single-user scan',
      contractor: 'Full HR Auditor Portal',
      builder: 'Multi-auditor + Audit Logs',
    },
    {
      label: 'Evidence & Manufacturer SDS Storage',
      starter: '5 GB',
      contractor: '25 GB',
      builder: '100 GB',
    },
    {
      label: 'Support & Onboarding SLA',
      starter: 'Next-business-day email',
      contractor: 'Priority email & phone',
      builder: 'Dedicated onboarding + same-day',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Commercial Navigation — 3-zone contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 text-white font-display font-bold text-xs tracking-tight shrink-0">
              SG
            </span>
            <span className="font-display font-bold text-base tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              SiteGuard OHS
            </span>
          </div>

          <nav
            aria-label="Product navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#features"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#pricing"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Compliance
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal('support')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Support
            </button>
          </nav>

          <div className="flex items-center gap-4 shrink-0">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onExploreDemo}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap shrink-0 transition-colors"
              >
                Open Workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => onStartTrial('contractor', billingCycle)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap shrink-0 transition-colors"
                >
                  Start 14-Day Free Trial
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="border-b border-slate-200 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs font-medium text-orange-700">
                Australian Construction &amp; Trade WHS Platform · All 8 States &amp; Territories
              </p>
              <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] max-w-2xl">
                Audit-ready site safety, SWMS, and QR sign-on built for Australian trades.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                Replace scattered folders and paper clipboards with one offline-ready workspace.
                Generate branded SWMS, track hazardous chemical SDS registers, run daily plant
                pre-starts, and export regulator-ready PDFs from any phone or desktop.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onStartTrial('contractor', billingCycle)}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md transition-colors whitespace-nowrap"
                >
                  Start 14-Day Free Trial
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onExploreDemo}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
                >
                  Explore Interactive Demo
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>No credit card required for 14-day trial</span>
                <span aria-hidden="true">·</span>
                <span>NSW · VIC · QLD · WA · SA · TAS · ACT · NT</span>
                <span aria-hidden="true">·</span>
                <span>Works offline as an installable PWA</span>
              </div>
            </div>

            {/* Domain-Authentic Operational Proof Panel */}
            <div className="lg:col-span-5">
              <div className="bg-slate-900 text-white rounded-lg border border-slate-800 p-6 space-y-5">
                <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                  <div>
                    <p className="text-xs font-medium text-slate-400">
                      Built-In Statutory Safeguards
                    </p>
                    <h2 className="text-base font-semibold text-white mt-0.5">
                      Ready for Site Inspection Day
                    </h2>
                  </div>
                  <BadgeCheck className="h-5 w-5 text-orange-400 shrink-0" />
                </div>

                <dl className="divide-y divide-slate-800 text-xs">
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">SWMS Compliance</dt>
                    <dd className="font-mono text-slate-100 text-right">
                      Reg 299(2)(c) · SHA-256 Binding
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">Notifiable Incidents</dt>
                    <dd className="font-mono text-slate-100 text-right">
                      ss. 35–39 · 5-Yr Retention Lock
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">Hazardous Chemicals</dt>
                    <dd className="font-mono text-slate-100 text-right">
                      Reg 330 · 16-Section SDS PDF
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">Worker Privacy</dt>
                    <dd className="font-mono text-slate-100 text-right">
                      Privacy Act 1988 · APP 5 &amp; 11
                    </dd>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-4">
                    <dt className="text-slate-400">Data Portability</dt>
                    <dd className="font-mono text-emerald-400 text-right">
                      1-Click Branded PDF &amp; JSON
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
          {/* Full-Width 4-Column Operational Standards Strip */}
          <div className="border-t border-slate-200 bg-slate-50">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p className="font-mono text-xl font-bold tabular-nums text-slate-900">8 / 8</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Australian state &amp; territory regulator profiles
                </p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold tabular-nums text-slate-900">&lt; 5 min</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Company branding to printable gate QR poster
                </p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold tabular-nums text-slate-900">5 Years</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Notifiable incident retention lock &amp; audit trail
                </p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold tabular-nums text-slate-900">Offline PWA</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Installable on iOS &amp; Android for basement sites
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Mechanism-to-Outcome Features */}
        <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-slate-500">How SiteGuard OHS Works on Site</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mt-1">
              Every WHS register connected in one fast field platform
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {mechanisms.map((item) => {
              const Icon = item.icon;
              return (
                <article
                  key={item.goal}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-3"
                >
                  <div className="flex items-center gap-2.5 text-slate-900">
                    <Icon className="h-5 w-5 text-orange-700 shrink-0" />
                    <h3 className="text-base font-semibold">{item.goal}</h3>
                  </div>
                  <p className="text-xs font-mono text-slate-500">{item.mechanism}</p>
                  <p className="text-sm text-slate-600 leading-relaxed">{item.outcome}</p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Transparent AUD Pricing */}
        <section id="pricing" className="border-t border-slate-200 bg-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500">Simple Australian Pricing</p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mt-1">
                  Transparent AUD plans with clear site &amp; seat limits
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Every plan starts with a full 14-day free trial and includes GST tax invoices.
                </p>
              </div>

              {/* Interactive Billing Cycle Segmented Control */}
              <div
                role="group"
                aria-label="Billing interval"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start"
              >
                <button
                  type="button"
                  aria-pressed={billingCycle === 'monthly'}
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    billingCycle === 'monthly'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  aria-pressed={billingCycle === 'annual'}
                  onClick={() => setBillingCycle('annual')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    billingCycle === 'annual'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Annual (Save 20%)
                </button>
              </div>
            </div>

            {/* Pricing Tier Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {PAID_PLAN_ORDER.map((tierId) => {
                const plan = COMMERCIAL_PLANS[tierId];
                const featured = tierId === 'contractor';
                return (
                  <div
                    key={tierId}
                    className={`rounded-lg p-6 flex flex-col justify-between space-y-6 ${
                      featured
                        ? 'bg-slate-900 text-white border border-slate-900'
                        : 'bg-white text-slate-900 border border-slate-200'
                    }`}
                  >
                    <div className="space-y-4">
                      <div>
                        <p
                          className={`text-xs font-medium ${
                            featured ? 'text-orange-400' : 'text-slate-500'
                          }`}
                        >
                          {plan.audience}
                        </p>
                        <h3 className="text-lg font-bold mt-0.5">{plan.name}</h3>
                      </div>

                      <div className="flex items-baseline gap-1.5">
                        <span className="font-mono text-3xl font-bold tabular-nums">
                          {formatAudPrice(plan, billingCycle)}
                        </span>
                        <span
                          className={`text-xs ${featured ? 'text-slate-400' : 'text-slate-500'}`}
                        >
                          / month {billingCycle === 'annual' ? 'billed annually' : '+ GST'}
                        </span>
                      </div>

                      <p
                        className={`text-xs leading-relaxed ${
                          featured ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        {plan.summary}
                      </p>

                      <ul className="space-y-2 pt-2 border-t border-current/10 text-xs">
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span>
                            {plan.maxActiveSites >= 999
                              ? 'Unlimited active job sites'
                              : `Up to ${plan.maxActiveSites} active job sites`}
                          </span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span>Up to {plan.maxTeamMembers} supervisor &amp; HR seats</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span>{plan.cloudEvidenceStorageGb} GB evidence &amp; SDS storage</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span>{plan.supportSla}</span>
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartTrial(tierId, billingCycle)}
                      className={`w-full py-2.5 px-4 text-xs font-semibold rounded-md transition-colors ${
                        featured
                          ? 'bg-orange-700 hover:bg-orange-600 text-white'
                          : 'bg-slate-900 hover:bg-slate-800 text-white'
                      }`}
                    >
                      Start 14-Day Trial — {plan.name}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Concrete Limit Comparison Table */}
            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-4 font-semibold">Capability &amp; Limit</th>
                    <th className="py-3 px-4 font-semibold">Sole Trader</th>
                    <th className="py-3 px-4 font-semibold text-slate-900">Trade Contractor</th>
                    <th className="py-3 px-4 font-semibold">Principal Builder</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {comparisonRows.map((row) => (
                    <tr key={row.label} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-900">{row.label}</td>
                      <td className="py-3 px-4 text-slate-600 font-mono tabular-nums">{row.starter}</td>
                      <td className="py-3 px-4 text-slate-900 font-mono tabular-nums font-medium">
                        {row.contractor}
                      </td>
                      <td className="py-3 px-4 text-slate-600 font-mono tabular-nums">{row.builder}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      {/* Commercial Footer */}
      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs text-slate-600">
              <span className="font-semibold text-slate-900">SiteGuard OHS</span> · Australian WHS
              Site Safety &amp; Compliance Platform
            </div>
            <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600">
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="hover:text-slate-900 underline-offset-2 hover:underline"
              >
                Terms of Service
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="hover:text-slate-900 underline-offset-2 hover:underline"
              >
                APP 1 Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('support')}
                className="hover:text-slate-900 underline-offset-2 hover:underline"
              >
                Help &amp; Support
              </button>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">{PCBU_WHS_DISCLAIMER}</p>
        </div>
      </footer>
    </div>
  );
};
