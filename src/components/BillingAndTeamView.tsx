import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Building2,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  MailPlus,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { getAuthIdToken } from '../firebase';
import {
  BillingCycle,
  PlanTierId,
  ServerCapabilities,
  UserRole,
  WorkspaceInvite,
  WorkspaceMemberInfo,
  WorkspaceSubscription,
} from '../types/ohs';
import { formatDateShort } from '../utils/ohsHelpers';
import {
  COMMERCIAL_PLANS,
  PAID_PLAN_ORDER,
  evaluatePlanQuota,
  formatAudPrice,
  getDefaultTrialSubscription,
  getPlanDefinition,
} from '../utils/subscriptionPlans';

interface BillingAndTeamViewProps {
  subscription: WorkspaceSubscription | undefined;
  activeSitesCount: number;
  workspaceId: string | null;
  authUser: User | null;
  members: WorkspaceMemberInfo[];
  invites: WorkspaceInvite[];
  onSignInGoogle: () => void;
  onCreateInvite: (input: { email: string; displayName: string; role: UserRole }) => Promise<void>;
  onRevokeInvite: (inviteId: string) => Promise<void>;
  onOpenOnboarding: () => void;
  onNotify: (message: string) => void;
}

export const BillingAndTeamView: React.FC<BillingAndTeamViewProps> = ({
  subscription,
  activeSitesCount,
  workspaceId,
  authUser,
  members,
  invites,
  onSignInGoogle,
  onCreateInvite,
  onRevokeInvite,
  onOpenOnboarding,
  onNotify,
}) => {
  const effectiveSub = subscription ?? getDefaultTrialSubscription();
  const currentPlan = getPlanDefinition(effectiveSub.planTier);
  const quota = evaluatePlanQuota(effectiveSub, {
    activeSitesCount,
    teamMembersCount: Math.max(1, members.length),
  });

  const [billingCycle, setBillingCycle] = useState<BillingCycle>(
    effectiveSub.billingCycle || 'annual'
  );
  const [capabilities, setCapabilities] = useState<ServerCapabilities | null>(null);
  const [checkoutBusyTier, setCheckoutBusyTier] = useState<PlanTierId | null>(null);
  const [portalBusy, setPortalBusy] = useState(false);
  const [billingNotice, setBillingNotice] = useState<string | null>(null);

  // Team Invite Form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('supervisor');
  const [inviting, setInviting] = useState(false);
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/capabilities')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ServerCapabilities | null) => {
        if (active && data) setCapabilities(data);
      })
      .catch(() => {
        // Offline or static preview
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCheckout = async (planTier: PlanTierId) => {
    if (!authUser) {
      onNotify('Sign in with Google first to link your subscription to your company workspace.');
      onSignInGoogle();
      return;
    }
    setCheckoutBusyTier(planTier);
    setBillingNotice(null);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) {
        setBillingNotice('Could not verify your session. Please sign in again.');
        return;
      }
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          planTier,
          billingCycle,
          workspaceId,
        }),
      });
      const data = (await res.json()) as { checkoutUrl?: string; error?: string };
      if (!res.ok || !data.checkoutUrl) {
        setBillingNotice(
          data.error ||
            'Stripe checkout is not yet active on this environment. Add STRIPE_SECRET_KEY in server secrets to go live.'
        );
        return;
      }
      window.location.assign(data.checkoutUrl);
    } catch {
      setBillingNotice('Unable to reach the billing server right now. Check your connection.');
    } finally {
      setCheckoutBusyTier(null);
    }
  };

  const handleOpenPortal = async () => {
    if (!authUser || !effectiveSub.stripeCustomerId) return;
    setPortalBusy(true);
    setBillingNotice(null);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) return;
      const res = await fetch('/api/billing/portal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ customerId: effectiveSub.stripeCustomerId }),
      });
      const data = (await res.json()) as { portalUrl?: string; error?: string };
      if (!res.ok || !data.portalUrl) {
        setBillingNotice(data.error || 'Unable to open Stripe Customer Portal.');
        return;
      }
      window.location.assign(data.portalUrl);
    } catch {
      setBillingNotice('Unable to connect to the billing portal.');
    } finally {
      setPortalBusy(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    if (!quota.canInviteMember) {
      onNotify(`Team seat limit (${quota.seatsLimit}) reached — upgrade your plan to invite more users.`);
      return;
    }
    setInviting(true);
    try {
      await onCreateInvite({
        email: inviteEmail.trim().toLowerCase(),
        displayName: inviteName.trim() || inviteEmail.trim().split('@')[0],
        role: inviteRole,
      });
      setInviteEmail('');
      setInviteName('');
      setInviteRole('supervisor');
    } finally {
      setInviting(false);
    }
  };

  const copyInviteLink = async (invite: WorkspaceInvite) => {
    const base = typeof window !== 'undefined' ? window.location.origin : '';
    const link = `${base}/?invite=${encodeURIComponent(invite.id)}&workspace=${encodeURIComponent(
      invite.workspaceId
    )}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedInviteId(invite.id);
      onNotify(`Copied invitation link for ${invite.email}.`);
      setTimeout(() => setCopiedInviteId(null), 2500);
    } catch {
      onNotify('Copy failed — please share the workspace ID manually.');
    }
  };

  const sitePct =
    quota.sitesLimit >= 999
      ? 12
      : Math.min(100, Math.round((quota.sitesUsed / Math.max(1, quota.sitesLimit)) * 100));
  const seatPct = Math.min(
    100,
    Math.round((quota.seatsUsed / Math.max(1, quota.seatsLimit)) * 100)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Commercial Subscription &amp; Tenant Governance
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-0.5">
            Plan, Billing &amp; Team Access
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your AUD subscription tier, monitor site and seat quotas, and invite supervisors
            or remote HR auditors by email.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenOnboarding}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
          >
            <Building2 className="h-3.5 w-3.5 text-orange-700" />
            Run Company Onboarding
          </button>
          {effectiveSub.stripeCustomerId && (
            <button
              type="button"
              disabled={portalBusy}
              onClick={() => void handleOpenPortal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap disabled:opacity-60"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {portalBusy ? 'Opening Portal...' : 'Stripe Billing Portal & GST Invoices'}
            </button>
          )}
        </div>
      </div>

      {/* Active Subscription & Quota Summary */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div className="flex items-start gap-3">
            <CreditCard className="h-5 w-5 text-orange-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Current Plan: {currentPlan.name}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Status:{' '}
                <span className="font-semibold text-slate-800 capitalize">
                  {effectiveSub.status}
                </span>{' '}
                ·{' '}
                {effectiveSub.status === 'trialing'
                  ? `Trial ends ${formatDateShort(effectiveSub.trialEndsAt)}`
                  : `Current period ends ${formatDateShort(effectiveSub.currentPeriodEnd)}`}
                {capabilities && (
                  <>
                    {' '}
                    · Billing Gateway:{' '}
                    <span
                      className={
                        capabilities.stripeConfigured
                          ? 'text-emerald-700 font-medium'
                          : 'text-amber-700 font-medium'
                      }
                    >
                      {capabilities.stripeConfigured ? 'Stripe AUD Live' : 'Awaiting Stripe Keys'}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-700">
            {formatAudPrice(currentPlan, effectiveSub.billingCycle)} / month
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">Active Job Sites</span>
              <span className="font-mono tabular-nums text-slate-900 font-semibold">
                {quota.sitesUsed} / {quota.sitesLimit >= 999 ? 'Unlimited' : quota.sitesLimit}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  !quota.canCreateSite
                    ? 'bg-red-600'
                    : quota.isNearSiteLimit
                    ? 'bg-amber-600'
                    : 'bg-slate-900'
                }`}
                style={{ width: `${sitePct}%` }}
              />
            </div>
            {!quota.canCreateSite && (
              <p className="text-xs text-red-700 font-medium">
                Active site quota reached — upgrade below to add additional job sites.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">Workspace Team Seats</span>
              <span className="font-mono tabular-nums text-slate-900 font-semibold">
                {quota.seatsUsed} / {quota.seatsLimit}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  !quota.canInviteMember ? 'bg-red-600' : 'bg-emerald-700'
                }`}
                style={{ width: `${seatPct}%` }}
              />
            </div>
            <p className="text-xs text-slate-500">
              Includes isolated tenant ownership, supervisors, and remote HR auditors.
            </p>
          </div>
        </div>

        {billingNotice && (
          <div className="p-3.5 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
            {billingNotice}
          </div>
        )}
      </section>

      {/* Plan Selection Grid */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">Upgrade or Switch Plan (AUD)</h2>
          <div
            role="group"
            aria-label="Billing interval"
            className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start"
          >
            <button
              type="button"
              aria-pressed={billingCycle === 'monthly'}
              onClick={() => setBillingCycle('monthly')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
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
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                billingCycle === 'annual'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Annual (Save 20%)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {PAID_PLAN_ORDER.map((tierId) => {
            const plan = COMMERCIAL_PLANS[tierId];
            const isCurrent = effectiveSub.planTier === tierId;
            return (
              <div
                key={tierId}
                className={`bg-white rounded-lg p-5 border flex flex-col justify-between space-y-5 ${
                  tierId === 'contractor' ? 'border-slate-900' : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div>
                    <p className="text-xs text-slate-500">{plan.audience}</p>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5">{plan.name}</h3>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                      {formatAudPrice(plan, billingCycle)}
                    </span>
                    <span className="text-xs text-slate-500">/ mo + GST</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                      <span>
                        {plan.maxActiveSites >= 999
                          ? 'Unlimited active job sites'
                          : `Up to ${plan.maxActiveSites} active sites`}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                      <span>Up to {plan.maxTeamMembers} team seats</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                      <span>{plan.cloudEvidenceStorageGb} GB cloud evidence storage</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent || checkoutBusyTier !== null}
                  onClick={() => void handleCheckout(tierId)}
                  className={`w-full py-2.5 px-4 text-xs font-semibold rounded-md transition-colors disabled:opacity-60 ${
                    isCurrent
                      ? 'bg-slate-100 text-slate-600 border border-slate-200 cursor-default'
                      : tierId === 'contractor'
                      ? 'bg-orange-700 hover:bg-orange-800 text-white'
                      : 'bg-slate-900 hover:bg-slate-800 text-white'
                  }`}
                >
                  {isCurrent
                    ? 'Current Plan'
                    : checkoutBusyTier === tierId
                    ? 'Connecting to Stripe...'
                    : `Select ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Email Team Invitations */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
          <div className="flex items-start gap-2.5">
            <Users className="h-5 w-5 text-slate-500 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Email-Based Team Invitations
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Invite Site Supervisors or Remote HR Auditors into your isolated company workspace
                using their email address.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Shield className="h-3.5 w-3.5 text-emerald-700" />
            <span>Tenant-isolated Firestore RBAC</span>
          </div>
        </div>

        <form onSubmit={handleInviteSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label htmlFor="invite-email" className="block text-xs font-medium text-slate-700 mb-1">
              Team Member Email *
            </label>
            <input
              id="invite-email"
              type="email"
              required
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="supervisor@contractor.com.au"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="invite-name" className="block text-xs font-medium text-slate-700 mb-1">
              Full Name
            </label>
            <input
              id="invite-name"
              type="text"
              value={inviteName}
              onChange={(e) => setInviteName(e.target.value)}
              placeholder="e.g. Sarah Mitchell"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="invite-role" className="block text-xs font-medium text-slate-700 mb-1">
              Workspace Role
            </label>
            <select
              id="invite-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as UserRole)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white focus:border-orange-600 focus:outline-none"
            >
              <option value="supervisor">Site Supervisor</option>
              <option value="hr_auditor">HR Compliance Auditor</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={inviting || !quota.canInviteMember}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 disabled:bg-slate-300 rounded-md whitespace-nowrap"
            >
              <MailPlus className="h-3.5 w-3.5" />
              {inviting ? 'Sending...' : 'Create Invite'}
            </button>
          </div>
        </form>

        {invites.length === 0 ? (
          <div className="p-6 text-center rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-500">
            No pending team invitations yet. Create an invite above to generate a shareable
            workspace join link.
          </div>
        ) : (
          <div className="border border-slate-200 rounded-md overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-2.5 px-4 font-semibold">Invitee</th>
                  <th className="py-2.5 px-4 font-semibold">Role</th>
                  <th className="py-2.5 px-4 font-semibold">Status &amp; Expiry</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {invites.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{inv.displayName}</div>
                      <div className="text-slate-500 font-mono text-[11px]">{inv.email}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {inv.role === 'hr_auditor' ? 'HR Compliance Auditor' : 'Site Supervisor'}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                      <span
                        className={
                          inv.status === 'pending'
                            ? 'text-amber-700 font-semibold'
                            : inv.status === 'accepted'
                            ? 'text-emerald-700 font-semibold'
                            : 'text-slate-400'
                        }
                      >
                        {inv.status}
                      </span>{' '}
                      · Exp {formatDateShort(inv.expiresAt)}
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-2 whitespace-nowrap">
                      {inv.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void copyInviteLink(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded"
                          >
                            {copiedInviteId === inv.id ? (
                              <Check className="h-3 w-3 text-emerald-700" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            {copiedInviteId === inv.id ? 'Copied' : 'Copy Link'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRevokeInvite(inv.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-white border border-slate-300 hover:bg-red-50 rounded"
                          >
                            <Trash2 className="h-3 w-3" />
                            Revoke
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
