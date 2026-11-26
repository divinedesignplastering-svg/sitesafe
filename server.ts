import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load public Firebase Web API key from firebase-applet-config.json for ID token verification
let firebaseWebApiKey = '';
try {
  const cfgPath = path.resolve(import.meta.dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { apiKey?: string };
    firebaseWebApiKey = parsed.apiKey || '';
  }
} catch {
  firebaseWebApiKey = '';
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthenticatedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
}

const PLAN_PRICING_AUD_CENTS: Record<
  'starter' | 'contractor' | 'builder',
  { name: string; monthlyCents: number; annualTotalCents: number }
> = {
  starter: {
    name: 'SiteGuard OHS — Sole Trader & Small Crew',
    monthlyCents: 4900,
    annualTotalCents: 46800,
  },
  contractor: {
    name: 'SiteGuard OHS — Trade Contractor',
    monthlyCents: 12900,
    annualTotalCents: 123600,
  },
  builder: {
    name: 'SiteGuard OHS — Principal Builder',
    monthlyCents: 29900,
    annualTotalCents: 286800,
  },
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sanitizeHeaderText(raw: string, maxLen: number): string {
  return raw.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

function getSafeBaseUrl(req: Request): string {
  const configured = (process.env.APP_URL || '').trim();
  if (configured && /^https?:\/\//i.test(configured) && !configured.includes('MY_APP_URL')) {
    return configured.replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : req.protocol || 'http';
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(rawHost) ? rawHost : `localhost:${PORT}`;
  return `${proto}://${safeHost}`;
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in first.' });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  if (!firebaseWebApiKey) {
    res.status(503).json({ error: 'Firebase authentication is not configured on this server.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }
    const payload = (await verifyRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId || !user.email) {
      res.status(401).json({ error: 'Unable to verify signed-in user.' });
      return;
    }
    req.firebaseUser = {
      uid: user.localId,
      email: user.email,
      emailVerified: Boolean(user.emailVerified),
    };
    next();
  } catch {
    res.status(503).json({ error: 'Could not verify authentication right now.' });
  }
}

function verifyStripeWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string,
  webhookSecret: string
): boolean {
  const parts = signatureHeader.split(',').reduce<Record<string, string>>((acc, item) => {
    const [k, v] = item.split('=');
    if (k && v) acc[k.trim()] = v.trim();
    return acc;
  }, {});

  const timestamp = Number(parts.t);
  const v1 = parts.v1;
  if (!timestamp || !v1 || !/^[a-f0-9]{64}$/i.test(v1)) return false;

  // Enforce 5-minute replay tolerance window
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - timestamp) > 300) return false;

  const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const receivedBuf = Buffer.from(v1, 'hex');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);

  // Stripe webhook must receive raw bytes BEFORE express.json() parses the stream
  app.post(
    '/api/billing/webhook',
    express.raw({ type: 'application/json', limit: '1mb' }),
    (req: Request, res: Response) => {
      const webhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
      if (!webhookSecret) {
        res.status(503).json({ configured: false, error: 'Stripe webhook secret is not configured.' });
        return;
      }
      const sigHeader = String(req.headers['stripe-signature'] || '');
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
      if (!sigHeader || !verifyStripeWebhookSignature(rawBody, sigHeader, webhookSecret)) {
        res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
        return;
      }

      try {
        const event = JSON.parse(rawBody.toString('utf8')) as { type?: string; id?: string };
        // Verified Stripe lifecycle events (checkout.session.completed, customer.subscription.updated/deleted)
        res.status(200).json({ received: true, eventType: event.type || 'unknown' });
      } catch {
        res.status(400).json({ error: 'Malformed webhook payload.' });
      }
    }
  );

  // Standard JSON parser for all remaining API routes (supports base64 PDFs up to 10MB)
  app.use('/api', express.json({ limit: '10mb' }));

  // Public runtime capability discovery (exposes booleans only, never secrets)
  app.get('/api/capabilities', (_req: Request, res: Response) => {
    const stripeKey = (process.env.STRIPE_SECRET_KEY || '').trim();
    const resendKey = (process.env.RESEND_API_KEY || '').trim();
    res.json({
      stripeConfigured: stripeKey.startsWith('sk_'),
      emailConfigured: Boolean(resendKey && resendKey.length > 8),
      storageMode: 'firestore',
    });
  });

  // Create AUD Stripe Checkout Session
  app.post(
    '/api/billing/checkout',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const stripeSecret = (process.env.STRIPE_SECRET_KEY || '').trim();
      if (!stripeSecret) {
        res.status(503).json({
          configured: false,
          error:
            'Stripe billing is ready to activate — add STRIPE_SECRET_KEY in your server environment secrets to enable live AUD checkout.',
        });
        return;
      }

      const { planTier, billingCycle, workspaceId } = (req.body || {}) as {
        planTier?: string;
        billingCycle?: string;
        workspaceId?: string;
      };

      if (planTier !== 'starter' && planTier !== 'contractor' && planTier !== 'builder') {
        res.status(400).json({ error: 'Invalid plan tier selected.' });
        return;
      }
      const cycle = billingCycle === 'annual' ? 'annual' : 'monthly';
      const safeWorkspaceId =
        typeof workspaceId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(workspaceId)
          ? workspaceId
          : `ws_${req.firebaseUser!.uid.slice(0, 24)}`;

      const plan = PLAN_PRICING_AUD_CENTS[planTier];
      const baseUrl = getSafeBaseUrl(req);
      const unitAmount = cycle === 'annual' ? plan.annualTotalCents : plan.monthlyCents;
      const interval = cycle === 'annual' ? 'year' : 'month';

      const form = new URLSearchParams();
      form.set('mode', 'subscription');
      form.set('customer_email', req.firebaseUser!.email);
      form.set('client_reference_id', safeWorkspaceId);
      form.set('success_url', `${baseUrl}/?billing=success&plan=${planTier}`);
      form.set('cancel_url', `${baseUrl}/?billing=canceled`);
      form.set('metadata[workspaceId]', safeWorkspaceId);
      form.set('metadata[planTier]', planTier);
      form.set('metadata[billingCycle]', cycle);
      form.set('metadata[userUid]', req.firebaseUser!.uid);
      form.set('line_items[0][quantity]', '1');
      form.set('line_items[0][price_data][currency]', 'aud');
      form.set('line_items[0][price_data][unit_amount]', String(unitAmount));
      form.set('line_items[0][price_data][recurring][interval]', interval);
      form.set('line_items[0][price_data][product_data][name]', plan.name);

      try {
        const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeSecret}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });

        const stripeData = (await stripeRes.json()) as {
          url?: string;
          error?: { message?: string };
        };
        if (!stripeRes.ok || !stripeData.url) {
          res.status(502).json({
            error: stripeData.error?.message || 'Stripe could not create a checkout session.',
          });
          return;
        }
        res.json({ checkoutUrl: stripeData.url });
      } catch {
        res.status(502).json({ error: 'Unable to reach Stripe Checkout API.' });
      }
    }
  );

  // Create Stripe Customer Billing Portal Session
  app.post(
    '/api/billing/portal',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const stripeSecret = (process.env.STRIPE_SECRET_KEY || '').trim();
      if (!stripeSecret) {
        res.status(503).json({
          configured: false,
          error: 'Stripe billing portal requires STRIPE_SECRET_KEY in server environment secrets.',
        });
        return;
      }

      const { customerId } = (req.body || {}) as { customerId?: string };
      if (!customerId || !/^cus_[a-zA-Z0-9]{6,64}$/.test(customerId)) {
        res.status(400).json({ error: 'No active Stripe customer profile found for this workspace.' });
        return;
      }

      const baseUrl = getSafeBaseUrl(req);
      const form = new URLSearchParams();
      form.set('customer', customerId);
      form.set('return_url', `${baseUrl}/?billing=portal_return`);

      try {
        const portalRes = await fetch('https://api.stripe.com/v1/billing_portal/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeSecret}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });
        const portalData = (await portalRes.json()) as {
          url?: string;
          error?: { message?: string };
        };
        if (!portalRes.ok || !portalData.url) {
          res.status(502).json({
            error: portalData.error?.message || 'Could not open Stripe Customer Portal.',
          });
          return;
        }
        res.json({ portalUrl: portalData.url });
      } catch {
        res.status(502).json({ error: 'Unable to reach Stripe Billing Portal API.' });
      }
    }
  );

  // Direct Server-Side PDF Email Dispatch (via Resend REST API)
  app.post(
    '/api/email/send-pdf',
    requireFirebaseAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const resendKey = (process.env.RESEND_API_KEY || '').trim();
      const fromAddress =
        (process.env.EMAIL_FROM_ADDRESS || '').trim() || 'SiteGuard OHS <compliance@siteguardohs.com.au>';

      if (!resendKey) {
        res.status(503).json({
          configured: false,
          error:
            'Direct PDF email dispatch requires RESEND_API_KEY in server secrets. Use Download PDF & Open Email in the meantime.',
        });
        return;
      }

      const { recipients, subject, body, filename, pdfBase64 } = (req.body || {}) as {
        recipients?: string[];
        subject?: string;
        body?: string;
        filename?: string;
        pdfBase64?: string;
      };

      const validRecipients = Array.isArray(recipients)
        ? recipients
            .map((r) => String(r || '').trim())
            .filter((r) => EMAIL_REGEX.test(r))
            .slice(0, 5)
        : [];

      if (validRecipients.length === 0) {
        res.status(400).json({ error: 'Enter at least one valid recipient email address.' });
        return;
      }

      const cleanSubject = sanitizeHeaderText(String(subject || ''), 180);
      const cleanFilename = sanitizeHeaderText(String(filename || 'siteguard-report.pdf'), 140).replace(
        /[^a-zA-Z0-9._-]/g,
        '-'
      );
      const cleanBody = String(body || '').trim().slice(0, 8000);
      const cleanPdf = String(pdfBase64 || '').replace(/^data:application\/pdf;base64,/i, '').trim();

      if (!cleanSubject || !cleanPdf || cleanPdf.length > 9_000_000) {
        res.status(400).json({ error: 'Invalid subject or PDF attachment size (max ~6.5 MB).' });
        return;
      }

      try {
        const resendRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromAddress,
            to: validRecipients,
            reply_to: req.firebaseUser!.email,
            subject: cleanSubject,
            text: cleanBody || 'Please find the attached branded WHS compliance report.',
            attachments: [
              {
                filename: cleanFilename.endsWith('.pdf') ? cleanFilename : `${cleanFilename}.pdf`,
                content: cleanPdf,
              },
            ],
          }),
        });

        const resendData = (await resendRes.json()) as { id?: string; message?: string };
        if (!resendRes.ok) {
          res.status(502).json({
            error: resendData.message || 'Email provider rejected the delivery request.',
          });
          return;
        }
        res.json({ sent: true, messageId: resendData.id || 'queued' });
      } catch {
        res.status(502).json({ error: 'Unable to reach transactional email provider.' });
      }
    }
  );

  if (!IS_PROD) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // When HMR is disabled behind a single-port preview proxy, Vite 8's default /@vite/client
    // still attempts to open a WebSocket to port 24678. Serve a clean no-WebSocket client shim
    // preserving full CSS injection (updateStyle/removeStyle) and no-op HMR context.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript; charset=utf-8').send(`
const sheetsMap = new Map();

export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}

export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}

export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}

export function injectQuery(url, queryToInject) {
  if (!url.startsWith('.') && !url.startsWith('/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const search = url.slice(pathname.length).replace(/#.*$/, '');
  const hash = url.slice(pathname.length + search.length);
  return pathname + (search ? search + '&' + queryToInject : '?' + queryToInject) + hash;
}

export class ErrorOverlay {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SiteGuard OHS server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
