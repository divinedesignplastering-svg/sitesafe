import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  BadgeCheck,
  BarChart3,
  Building2,
  ClipboardCheck,
  Cloud,
  Contrast,
  CreditCard,
  FileSearch,
  FileSpreadsheet,
  FlaskConical,
  Globe,
  LayoutDashboard,
  LogIn,
  LogOut,
  Megaphone,
  Moon,
  Palette,
  Plus,
  ShieldAlert,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { CompanyBranding, NavSection, Site, ThemeMode, UserRole } from '../types/ohs';

interface SidebarProps {
  branding: CompanyBranding;
  sites: Site[];
  activeSiteId: string;
  onSelectSite: (siteId: string) => void;
  onOpenNewSiteModal: () => void;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  counts: {
    openIncidents: number;
    openHazards: number;
    inspectionsCount: number;
    activeSwms: number;
    sdsCount: number;
    inductionsCount: number;
    workersOnSite: number;
    toolboxCount: number;
    openActionsCount: number;
    missingAuditData: number;
  };
  authUser: User | null;
  userRole: UserRole | null;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onOpenStorefront: () => void;
  themeMode?: ThemeMode;
  onChangeThemeMode?: (mode: ThemeMode) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const AVATAR_URL = '/src/assets/images/avatar_safety_officer_1795655383327.jpg';

export const Sidebar: React.FC<SidebarProps> = ({
  branding,
  sites,
  activeSiteId,
  onSelectSite,
  onOpenNewSiteModal,
  activeSection,
  onSelectSection,
  counts,
  authUser,
  userRole,
  onSignInGoogle,
  onSignOut,
  onOpenStorefront,
  themeMode = 'standard',
  onChangeThemeMode,
  mobileOpen,
  onCloseMobile,
}) => {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const primaryNav: Array<{
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }> = [
    { id: 'overview', label: 'Site Overview', icon: LayoutDashboard },
    { id: 'swms', label: 'SWMS & SOPs', icon: FileSpreadsheet, count: counts.activeSwms },
    { id: 'sds', label: 'Safety Data Sheets', icon: FlaskConical, count: counts.sdsCount },
    { id: 'inspections', label: 'Daily Checklists', icon: ClipboardCheck, count: counts.inspectionsCount },
    { id: 'toolbox', label: 'Toolbox Talks', icon: Megaphone, count: counts.toolboxCount },
    { id: 'incidents', label: 'Incident Reporting', icon: ShieldAlert, count: counts.openIncidents },
    { id: 'hazards', label: 'Hazard Register', icon: AlertTriangle, count: counts.openHazards },
    { id: 'actions', label: 'Actions & Analytics', icon: BarChart3, count: counts.openActionsCount },
    { id: 'inductions', label: 'Digital Inductions', icon: BadgeCheck, count: counts.inductionsCount },
    { id: 'register', label: 'Sign-On & Emergency', icon: Users, count: counts.workersOnSite },
    { id: 'hr-audit', label: 'HR Audit & Remote', icon: FileSearch, count: counts.missingAuditData },
  ];

  const handleNavClick = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200 select-none">
      {/* Brand mark — reflects uploaded company logo when set */}
      <div className="flex items-center justify-between h-16 px-5 border-b border-slate-200">
        <button
          type="button"
          onClick={() => handleNavClick('overview')}
          className="flex items-center gap-2.5 text-left min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 rounded"
        >
          {branding.logoDataUrl ? (
            <img
              src={branding.logoDataUrl}
              alt={`${branding.companyName} logo`}
              className="h-8 w-8 rounded object-contain border border-slate-200 p-0.5 shrink-0 bg-white"
            />
          ) : (
            <span
              className="flex h-7 w-7 items-center justify-center rounded-md text-white font-display font-bold text-xs tracking-tight shrink-0"
              style={{ backgroundColor: branding.accentColor || '#0F172A' }}
            >
              SG
            </span>
          )}
          <span className="font-display font-bold text-sm tracking-tight text-slate-900 truncate whitespace-nowrap">
            {branding.logoDataUrl ? branding.companyName : 'SiteGuard OHS'}
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-md"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Site Selector */}
      <div className="px-4 py-4 border-b border-slate-200">
        <div className="flex items-center justify-between mb-1.5">
          <label htmlFor="active-site-select" className="text-xs font-medium text-slate-500">
            Active Job Site
          </label>
          <button
            type="button"
            onClick={onOpenNewSiteModal}
            className="inline-flex items-center gap-1 text-xs font-medium text-orange-700 hover:text-orange-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Site
          </button>
        </div>
        <div className="relative">
          <Building2 className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <select
            id="active-site-select"
            value={activeSiteId}
            onChange={(e) => onSelectSite(e.target.value)}
            className="w-full appearance-none rounded-md border border-slate-200 bg-slate-50 py-2 pl-8 pr-7 text-xs font-medium text-slate-900 focus:border-orange-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-600/20 truncate"
          >
            {sites.map((site) => (
              <option key={site.id} value={site.id}>
                {site.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Navigation */}
      <nav aria-label="OHS Modules" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {primaryNav.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between gap-2 rounded-md px-3 py-2.5 text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-orange-400' : 'text-slate-400'}`} />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span
                  className={`font-mono text-xs tabular-nums shrink-0 ${
                    active ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}

        {/* Commercial Settings: Branding, Billing & Storefront */}
        <div className="pt-3 mt-3 border-t border-slate-200 space-y-1">
          <button
            type="button"
            onClick={() => handleNavClick('branding')}
            className={`w-full flex items-center justify-between gap-2 rounded-md px-3 py-2.5 text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 ${
              activeSection === 'branding'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Palette
                className={`h-4 w-4 shrink-0 ${
                  activeSection === 'branding' ? 'text-orange-400' : 'text-slate-400'
                }`}
              />
              <span className="truncate whitespace-nowrap">Branding &amp; PDF Design</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('billing')}
            className={`w-full flex items-center justify-between gap-2 rounded-md px-3 py-2.5 text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 ${
              activeSection === 'billing'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <CreditCard
                className={`h-4 w-4 shrink-0 ${
                  activeSection === 'billing' ? 'text-orange-400' : 'text-slate-400'
                }`}
              />
              <span className="truncate whitespace-nowrap">Plan, Billing &amp; Team</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onOpenStorefront();
            }}
            className="w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors duration-150"
          >
            <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="truncate whitespace-nowrap">Storefront &amp; Pricing</span>
          </button>
        </div>

        {/* Mobile-Only Display Theme Switcher for Field Phones */}
        {onChangeThemeMode && (
          <div className="pt-3 mt-3 border-t border-slate-200 md:hidden">
            <p className="px-1 mb-1.5 text-[11px] font-medium text-slate-500">Field Display Mode</p>
            <div
              role="group"
              aria-label="Mobile display theme mode"
              className="grid grid-cols-3 gap-1 p-0.5 rounded-md border border-slate-200 bg-slate-100"
            >
              {(
                [
                  { id: 'standard', label: 'Standard', icon: Sun },
                  { id: 'outdoor', label: 'Outdoor', icon: Contrast },
                  { id: 'dark', label: 'Dark', icon: Moon },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeThemeMode(opt.id)}
                    className={`inline-flex items-center justify-center gap-1 py-1.5 text-[11px] font-medium rounded transition-colors ${
                      active ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </nav>

      {/* Remote Account / Safety Officer Profile Footer */}
      <div className="px-4 py-3.5 border-t border-slate-200 space-y-2.5">
        {authUser ? (
          <>
            <div className="flex items-center gap-3">
              {authUser.photoURL && !avatarFailed ? (
                <img
                  src={authUser.photoURL}
                  alt={authUser.displayName || 'Signed in user'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-9 w-9 rounded-md object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="h-9 w-9 rounded-md bg-slate-900 text-white font-display font-semibold text-xs flex items-center justify-center shrink-0">
                  {(authUser.displayName || authUser.email || 'HR').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-900 truncate">
                  {authUser.displayName || authUser.email}
                </p>
                <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 truncate">
                  <Cloud className="h-3 w-3 shrink-0" />
                  {userRole === 'hr_auditor' ? 'Remote HR Auditor' : 'Cloud Synced'}
                </p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 text-slate-400 hover:text-slate-800 rounded"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center gap-3">
              {!avatarFailed ? (
                <img
                  src={AVATAR_URL}
                  alt="Callum Reid, WHS Site Supervisor"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-8 w-8 rounded-md object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="h-8 w-8 rounded-md bg-slate-200 text-slate-700 font-display font-semibold text-xs flex items-center justify-center shrink-0">
                  CR
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 truncate">
                  {branding.safetyContact.split('—')[0].trim() || 'Callum Reid'}
                </p>
                <p className="text-[11px] text-slate-500 truncate">Local Mode · Sign in to sync</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignInGoogle}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap"
            >
              <LogIn className="h-3.5 w-3.5" />
              Remote HR Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 no-print">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
