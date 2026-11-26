import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, Mail, Send, X } from 'lucide-react';
import { getAuthIdToken } from '../firebase';
import { ServerCapabilities } from '../types/ohs';
import { getLastGeneratedPdfAsync } from '../utils/pdfLoader';

interface EmailPdfModalProps {
  open: boolean;
  onClose: () => void;
  documentTitle: string;
  referenceCode: string;
  defaultSubject: string;
  defaultBody: string;
  onGeneratePdf: () => string | Promise<string>; // generates & downloads PDF, returns filename
  onNotify: (message: string) => void;
}

export const EmailPdfModal: React.FC<EmailPdfModalProps> = ({
  open,
  onClose,
  documentTitle,
  referenceCode,
  defaultSubject,
  defaultBody,
  onGeneratePdf,
  onNotify,
}) => {
  const [recipient, setRecipient] = useState('');
  const [subject, setSubject] = useState(defaultSubject);
  const [body, setBody] = useState(defaultBody);
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [sendingDirect, setSendingDirect] = useState(false);
  const [capabilities, setCapabilities] = useState<ServerCapabilities | null>(null);
  const [directError, setDirectError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSubject(defaultSubject);
    setBody(defaultBody);
    setCopied(false);
    setExporting(false);
    setSendingDirect(false);
    setDirectError(null);

    let active = true;
    fetch('/api/capabilities')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ServerCapabilities | null) => {
        if (active && data) setCapabilities(data);
      })
      .catch(() => {
        // Offline or static mode — fallback to mailto flow
      });

    return () => {
      active = false;
    };
  }, [open, defaultSubject, defaultBody]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const parsedRecipients = recipient
    .split(/[,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);

  const handleDirectSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingDirect || exporting) return;
    setDirectError(null);

    if (parsedRecipients.length === 0) {
      setDirectError('Enter at least one recipient email address to send directly.');
      return;
    }

    setSendingDirect(true);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) {
        setDirectError(
          'Sign in with Google to use direct server email dispatch, or click Download PDF & Open Email.'
        );
        return;
      }

      const filename = await onGeneratePdf();
      const captured = await getLastGeneratedPdfAsync();
      if (!captured?.base64) {
        setDirectError('Could not capture PDF attachment. Use Download PDF & Open Email instead.');
        return;
      }

      const res = await fetch('/api/email/send-pdf', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          recipients: parsedRecipients,
          subject: subject.trim(),
          body: body.trim(),
          filename: captured.filename || filename,
          pdfBase64: captured.base64,
        }),
      });

      const payload = (await res.json()) as { sent?: boolean; error?: string };
      if (!res.ok || !payload.sent) {
        setDirectError(
          payload.error ||
            'Direct email delivery failed. You can still use Download PDF & Open Email below.'
        );
        return;
      }

      onNotify(`Sent branded PDF (${filename}) directly to ${parsedRecipients.join(', ')}.`);
      onClose();
    } catch {
      setDirectError('Could not reach email server. Check your connection or download locally.');
    } finally {
      setSendingDirect(false);
    }
  };

  const handleDownloadAndEmail = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (exporting || sendingDirect) return;
    setExporting(true);
    try {
      const filename = await onGeneratePdf();
      const fullBody = `${body}\n\n[Please attach downloaded PDF: ${filename}]`;
      const mailtoUrl = `mailto:${encodeURIComponent(recipient.trim())}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(fullBody)}`;
      const link = document.createElement('a');
      link.href = mailtoUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onNotify(`Downloaded ${filename} and opened email draft.`);
      onClose();
    } catch {
      onNotify('Could not generate PDF. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const handleCopyBody = async () => {
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
      setCopied(true);
      onNotify('Copied email subject and summary to clipboard.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onNotify('Could not copy automatically — please select and copy the message text.');
    }
  };

  const directEnabled = Boolean(capabilities?.emailConfigured);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px] no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-pdf-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-slate-500">{referenceCode}</p>
            <h2 id="email-pdf-heading" className="text-base font-semibold text-slate-900 mt-0.5">
              {directEnabled ? 'Send Branded PDF Report' : 'Prepare PDF for Email'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-md">{documentTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close email dialog"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={directEnabled ? handleDirectSend : handleDownloadAndEmail}
          className="p-6 space-y-4"
        >
          <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
            {directEnabled ? (
              <>
                Direct server email dispatch is active. Clicking{' '}
                <span className="font-semibold text-slate-900">Send Branded PDF Directly</span>{' '}
                attaches the generated PDF automatically and dispatches it with your signed-in
                address as reply-to.
              </>
            ) : (
              <>
                Clicking{' '}
                <span className="font-semibold text-slate-900">Download PDF &amp; Open Email</span>{' '}
                saves the branded PDF to your device and opens your mail client with the recipient,
                subject, and summary pre-filled so you can attach the PDF directly.
              </>
            )}
          </div>

          {directError && (
            <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900">
              {directError}
            </div>
          )}

          <div>
            <label htmlFor="email-to" className="block text-xs font-medium text-slate-700 mb-1">
              Recipient Email(s) {directEnabled ? '*' : ''}
            </label>
            <input
              id="email-to"
              type="text"
              required={directEnabled}
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="supervisor@contractor.com.au, safety@client.com.au"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
            />
          </div>

          <div>
            <label htmlFor="email-subject" className="block text-xs font-medium text-slate-700 mb-1">
              Subject
            </label>
            <input
              id="email-subject"
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
            />
          </div>

          <div>
            <label htmlFor="email-body" className="block text-xs font-medium text-slate-700 mb-1">
              Cover Message
            </label>
            <textarea
              id="email-body"
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-600/20"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exporting || sendingDirect}
                onClick={async () => {
                  if (exporting || sendingDirect) return;
                  setExporting(true);
                  try {
                    const filename = await onGeneratePdf();
                    onNotify(`Downloaded branded PDF: ${filename}`);
                  } catch {
                    onNotify('Could not generate PDF. Please try again.');
                  } finally {
                    setExporting(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                {exporting ? 'Preparing PDF...' : 'Download PDF Only'}
              </button>
              <button
                type="button"
                onClick={handleCopyBody}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy Text'}
              </button>
              {directEnabled && (
                <button
                  type="button"
                  disabled={exporting || sendingDirect}
                  onClick={() => void handleDownloadAndEmail()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap disabled:opacity-60"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Open Mail Client
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={exporting || sendingDirect}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap disabled:opacity-60"
            >
              {directEnabled ? <Send className="h-3.5 w-3.5" /> : <Mail className="h-3.5 w-3.5" />}
              {sendingDirect
                ? 'Sending PDF...'
                : exporting
                ? 'Generating PDF...'
                : directEnabled
                ? 'Send Branded PDF Directly'
                : 'Download PDF & Open Email'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
