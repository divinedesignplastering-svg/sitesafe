import { OhsStore, SiteInductionRecord, WorkerCredentialType } from '../types/ohs';

export type ExpiryStatus = 'expired' | 'expiring-soon' | 'valid' | 'no-expiry';

export interface ExpiryEvaluation {
  status: ExpiryStatus;
  daysRemaining: number | null;
  label: string;
}

export interface CredentialExpiryAlert {
  id: string;
  siteId: string;
  siteName: string;
  inductionId: string;
  workerName: string;
  company: string;
  trade: string;
  credentialType: WorkerCredentialType | 'Site Induction';
  cardNumber: string;
  expiryDate: string;
  status: ExpiryStatus;
  daysRemaining: number | null;
  label: string;
}

/**
 * Evaluates a YYYY-MM-DD (or free-text) expiry date against today.
 * - Expired (< 0 days): status 'expired' (Red)
 * - Within 30 days (0..30 days): status 'expiring-soon' (Yellow)
 * - Valid (> 30 days): status 'valid'
 */
export function evaluateExpiryDate(
  rawDate: string | undefined | null,
  referenceDate: Date = new Date()
): ExpiryEvaluation {
  const cleaned = (rawDate ?? '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'no expiry' || cleaned.toLowerCase() === 'tbc') {
    return {
      status: 'no-expiry',
      daysRemaining: null,
      label: cleaned || 'No Expiry',
    };
  }

  const parsed = new Date(`${cleaned}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return {
      status: 'no-expiry',
      daysRemaining: null,
      label: cleaned,
    };
  }

  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const diffMs = parsed.getTime() - todayMidnight.getTime();
  const daysRemaining = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    const overdueDays = Math.abs(daysRemaining);
    return {
      status: 'expired',
      daysRemaining,
      label: overdueDays === 1 ? 'Expired 1 day ago' : `Expired ${overdueDays} days ago`,
    };
  }

  if (daysRemaining === 0) {
    return {
      status: 'expiring-soon',
      daysRemaining: 0,
      label: 'Expires today',
    };
  }

  if (daysRemaining <= 30) {
    return {
      status: 'expiring-soon',
      daysRemaining,
      label: daysRemaining === 1 ? 'Expires in 1 day' : `Expires in ${daysRemaining} days`,
    };
  }

  return {
    status: 'valid',
    daysRemaining,
    label: `Valid (${daysRemaining}d left)`,
  };
}

export function collectInductionExpiryAlerts(
  inductions: SiteInductionRecord[],
  siteNameById: Map<string, string>,
  referenceDate: Date = new Date()
): CredentialExpiryAlert[] {
  const alerts: CredentialExpiryAlert[] = [];

  for (const rec of inductions) {
    const siteName = siteNameById.get(rec.siteId) ?? 'Active Site';
    const creds = rec.credentials ?? [];

    for (const cred of creds) {
      const evaluation = evaluateExpiryDate(cred.expiryDate, referenceDate);
      if (evaluation.status === 'expired' || evaluation.status === 'expiring-soon') {
        alerts.push({
          id: `${rec.id}-${cred.id}`,
          siteId: rec.siteId,
          siteName,
          inductionId: rec.id,
          workerName: rec.workerName,
          company: rec.company,
          trade: rec.trade,
          credentialType: cred.type,
          cardNumber: cred.cardNumber,
          expiryDate: cred.expiryDate,
          status: evaluation.status,
          daysRemaining: evaluation.daysRemaining,
          label: evaluation.label,
        });
      }
    }

    // Also evaluate the overall site induction expiry date
    const indEval = evaluateExpiryDate(rec.expiresAt, referenceDate);
    if (indEval.status === 'expired' || indEval.status === 'expiring-soon') {
      alerts.push({
        id: `${rec.id}-induction-exp`,
        siteId: rec.siteId,
        siteName,
        inductionId: rec.id,
        workerName: rec.workerName,
        company: rec.company,
        trade: rec.trade,
        credentialType: 'Site Induction',
        cardNumber: rec.inductionNumber,
        expiryDate: rec.expiresAt,
        status: indEval.status,
        daysRemaining: indEval.daysRemaining,
        label: indEval.label,
      });
    }
  }

  // Sort expired first (most overdue first), then soonest expiring
  return alerts.sort((a, b) => (a.daysRemaining ?? 9999) - (b.daysRemaining ?? 9999));
}

export function collectWorkspaceExpiryAlerts(
  store: OhsStore,
  referenceDate: Date = new Date()
): CredentialExpiryAlert[] {
  const siteMap = new Map(store.sites.map((s) => [s.id, s.name]));
  return collectInductionExpiryAlerts(store.inductions, siteMap, referenceDate);
}
