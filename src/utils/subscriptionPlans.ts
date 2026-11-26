import { BillingCycle, PlanTierId, WorkspaceSubscription } from '../types/ohs';

export interface PlanDefinition {
  id: PlanTierId;
  name: string;
  audience: string;
  monthlyPriceAud: number;
  annualMonthlyAud: number; // per month when billed annually (20% off)
  maxActiveSites: number; // Infinity represented by 999 for display
  maxTeamMembers: number;
  pdfDispatchIncluded: boolean;
  hrAuditPortal: boolean;
  cloudEvidenceStorageGb: number;
  supportSla: string;
  summary: string;
}

export const COMMERCIAL_PLANS: Record<PlanTierId, PlanDefinition> = {
  trial: {
    id: 'trial',
    name: '14-Day Free Trial',
    audience: 'For evaluating on a live project',
    monthlyPriceAud: 0,
    annualMonthlyAud: 0,
    maxActiveSites: 3,
    maxTeamMembers: 5,
    pdfDispatchIncluded: true,
    hrAuditPortal: true,
    cloudEvidenceStorageGb: 2,
    supportSla: 'Email support (business hours AEST)',
    summary: 'Full access to SWMS, SDS, QR sign-on, inspections, and branded PDF reports for 14 days.',
  },
  starter: {
    id: 'starter',
    name: 'Sole Trader & Small Crew',
    audience: 'For 1–5 workers on up to 2 sites',
    monthlyPriceAud: 49,
    annualMonthlyAud: 39,
    maxActiveSites: 2,
    maxTeamMembers: 5,
    pdfDispatchIncluded: true,
    hrAuditPortal: false,
    cloudEvidenceStorageGb: 5,
    supportSla: 'Next-business-day email support',
    summary: 'Essential WHS compliance for independent trades needing fast branded SWMS, SDS, and QR sign-on.',
  },
  contractor: {
    id: 'contractor',
    name: 'Trade Contractor',
    audience: 'For growing subcontractors up to 10 sites',
    monthlyPriceAud: 129,
    annualMonthlyAud: 103,
    maxActiveSites: 10,
    maxTeamMembers: 25,
    pdfDispatchIncluded: true,
    hrAuditPortal: true,
    cloudEvidenceStorageGb: 25,
    supportSla: 'Priority email & phone support (AEST)',
    summary: 'Multi-site WHS registers, remote HR auditor workspace, expiry alerts, and automated PDF dispatch.',
  },
  builder: {
    id: 'builder',
    name: 'Principal Builder',
    audience: 'For commercial builders & principal contractors',
    monthlyPriceAud: 299,
    annualMonthlyAud: 239,
    maxActiveSites: 999,
    maxTeamMembers: 100,
    pdfDispatchIncluded: true,
    hrAuditPortal: true,
    cloudEvidenceStorageGb: 100,
    supportSla: 'Dedicated onboarding & same-day SLA',
    summary: 'Unlimited active job sites, multi-state WHS governance, HR audit packs, and enterprise compliance backups.',
  },
};

export const PAID_PLAN_ORDER: PlanTierId[] = ['starter', 'contractor', 'builder'];

export function getPlanDefinition(tier?: PlanTierId): PlanDefinition {
  if (!tier || !COMMERCIAL_PLANS[tier]) return COMMERCIAL_PLANS.trial;
  return COMMERCIAL_PLANS[tier];
}

export function getDefaultTrialSubscription(now: Date = new Date()): WorkspaceSubscription {
  const ends = new Date(now.getTime());
  ends.setDate(ends.getDate() + 14);
  const isoEnd = ends.toISOString();
  return {
    planTier: 'trial',
    billingCycle: 'monthly',
    status: 'trialing',
    maxActiveSites: COMMERCIAL_PLANS.trial.maxActiveSites,
    maxTeamMembers: COMMERCIAL_PLANS.trial.maxTeamMembers,
    trialEndsAt: isoEnd,
    currentPeriodEnd: isoEnd,
    stripeCustomerId: null,
  };
}

export function formatAudPrice(plan: PlanDefinition, cycle: BillingCycle): string {
  const amount = cycle === 'annual' ? plan.annualMonthlyAud : plan.monthlyPriceAud;
  if (amount === 0) return '$0 AUD';
  return `$${amount} AUD`;
}

export interface PlanQuotaCheck {
  sitesUsed: number;
  sitesLimit: number;
  canCreateSite: boolean;
  seatsUsed: number;
  seatsLimit: number;
  canInviteMember: boolean;
  isNearSiteLimit: boolean;
}

export function evaluatePlanQuota(
  subscription: WorkspaceSubscription | undefined,
  usage: { activeSitesCount: number; teamMembersCount: number }
): PlanQuotaCheck {
  const effective = subscription ?? getDefaultTrialSubscription();
  const plan = getPlanDefinition(effective.planTier);
  const sitesLimit = effective.maxActiveSites || plan.maxActiveSites;
  const seatsLimit = effective.maxTeamMembers || plan.maxTeamMembers;
  const sitesUsed = Math.max(0, usage.activeSitesCount);
  const seatsUsed = Math.max(1, usage.teamMembersCount);

  return {
    sitesUsed,
    sitesLimit,
    canCreateSite: sitesLimit >= 999 || sitesUsed < sitesLimit,
    seatsUsed,
    seatsLimit,
    canInviteMember: seatsLimit >= 100 || seatsUsed < seatsLimit,
    isNearSiteLimit: sitesLimit < 999 && sitesUsed >= Math.max(1, sitesLimit - 1),
  };
}
