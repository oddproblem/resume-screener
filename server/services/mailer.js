import nodemailer from 'nodemailer';

/**
 * Two ways to send:
 *  - Brevo HTTP API (BREVO_API_KEY): works on hosts that block SMTP ports, e.g. Render's free plan.
 *    The sender address (MAIL_FROM_EMAIL, or GMAIL_USER) must be a verified sender in Brevo.
 *  - Gmail SMTP (GMAIL_USER + GMAIL_APP_PASSWORD, a Google App Password): fine locally or on paid hosts.
 * When both are set, Brevo wins.
 */

let transporter = null;

export function mailConfig() {
  const user = (process.env.GMAIL_USER || '').trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  const brevoKey = (process.env.BREVO_API_KEY || '').trim();
  const fromEmail = (process.env.MAIL_FROM_EMAIL || user).trim();
  const provider = brevoKey && fromEmail ? 'brevo' : user && pass ? 'gmail' : null;
  return {
    configured: Boolean(provider),
    provider,
    user,
    pass,
    brevoKey,
    fromEmail: provider === 'gmail' ? user : fromEmail,
    fromName: (process.env.MAIL_FROM_NAME || 'HRez Recruiting').trim(),
    dailyLimit: Math.max(1, parseInt(process.env.MAIL_DAILY_LIMIT_PER_VISITOR, 10) || 100),
  };
}

function notConfigured() {
  const err = new Error('Email is not configured on the server (set BREVO_API_KEY + MAIL_FROM_EMAIL, or GMAIL_USER + GMAIL_APP_PASSWORD).');
  err.status = 503;
  return err;
}

function getTransporter(cfg) {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      pool: true,
      maxConnections: 2,
      // Fail fast instead of hanging when the host blocks SMTP
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
      auth: { user: cfg.user, pass: cfg.pass },
    });
  }
  return transporter;
}

/** Send one message with whichever provider is configured. Returns a message id. */
async function deliver({ fromName, to, replyTo, subject, text, html }) {
  const cfg = mailConfig();
  if (!cfg.configured) throw notConfigured();

  if (cfg.provider === 'brevo') {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': cfg.brevoKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: fromName, email: cfg.fromEmail },
        to: [{ email: to }],
        ...(replyTo ? { replyTo: { email: replyTo } } : {}),
        subject,
        textContent: text,
        htmlContent: html,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error('[mail] Brevo error', res.status, data?.code, data?.message);
      throw new Error(`Brevo rejected the email (${res.status}${data?.message ? `: ${data.message}` : ''})`);
    }
    return data.messageId || null;
  }

  try {
    const info = await getTransporter(cfg).sendMail({
      from: { name: fromName, address: cfg.user },
      to,
      replyTo: replyTo || undefined,
      subject,
      text,
      html,
    });
    return info.messageId;
  } catch (err) {
    console.error('[mail] Gmail SMTP error', err.code || '', err.message);
    if (['ETIMEDOUT', 'ESOCKET', 'ECONNECTION', 'ENETUNREACH'].includes(err.code)) {
      throw new Error('Could not reach Gmail SMTP. The host may block SMTP ports (Render free plan does); use BREVO_API_KEY instead.');
    }
    if (err.code === 'EAUTH') throw new Error('Gmail rejected the login. Check GMAIL_USER and that GMAIL_APP_PASSWORD is an App Password.');
    throw err;
  }
}

// ─── Recipient checks ────────────────────────────────────────────────────────

const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

// Reserved / documentation domains, plus the addresses the built-in samples used before they
// were moved to example.com. Samples stored by older versions still carry these.
const RESERVED_TLDS = ['example', 'test', 'invalid', 'localhost', 'local'];
const RESERVED_DOMAINS = ['example.com', 'example.org', 'example.net'];
const LEGACY_SAMPLE_EMAILS = new Set([
  'alex.chen@devmail.io',
  'sarah.patel@ai-labs.org',
  'marcus.vance@cloudinfra.net',
  'emily.zhao@webdev.io',
  'al.chen.eng@gmail.com',
]);

/** @returns {null | string} reason the address can't be mailed, or null when it's fine */
export function recipientProblem(email) {
  if (!email) return 'No email address found in the resume';
  const addr = String(email).trim().toLowerCase();
  if (addr.length > 254 || !EMAIL_RE.test(addr)) return 'Email address looks invalid';
  if (LEGACY_SAMPLE_EMAILS.has(addr)) return 'Sample candidate (not a real person)';
  const domain = addr.split('@')[1];
  const tld = domain.split('.').pop();
  if (RESERVED_DOMAINS.includes(domain) || RESERVED_TLDS.includes(tld)) return 'Sample / placeholder address';
  return null;
}

// ─── Templates ───────────────────────────────────────────────────────────────

export const DEFAULT_TEMPLATES = {
  selected: {
    subject: 'Good news: you have moved to the next round for {{role}}',
    body: `Hi {{name}},

Thank you for applying for the {{role}} position at {{company}}. We enjoyed reviewing your profile and are happy to let you know that you have been shortlisted for the next round of our hiring process.

Our team will reach out shortly with the details and scheduling options for the next step. In the meantime, feel free to reply to this email if you have any questions.

Congratulations, and we look forward to speaking with you!

Best regards,
{{sender}}
{{company}}`,
  },
  rejected: {
    subject: 'Update on your application for {{role}}',
    body: `Hi {{name}},

Thank you for your interest in the {{role}} position at {{company}} and for the time you put into your application.

After careful review, we regret to inform you that we will not be moving forward with your application at this time. This was a difficult decision given the number of strong applicants.

We will keep your profile on file and may reach out if a role that better matches your experience opens up. We wish you every success in your job search.

Kind regards,
{{sender}}
{{company}}`,
  },
};

const escapeHtml = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Replace {{name}}, {{role}}, {{company}}, {{sender}} (unknown placeholders are left as they are). */
export function fillTemplate(text, vars) {
  return String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, key) => (key in vars ? String(vars[key] ?? '') : m));
}

function renderHtml({ bodyText, kind, company }) {
  const accent = kind === 'selected' ? '#10B981' : '#6366F1';
  const label = kind === 'selected' ? 'Next round' : 'Application update';
  const paragraphs = escapeHtml(bodyText)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 16px 0;line-height:1.6;">${p.replace(/\n/g, '<br>')}</p>`)
    .join('');

  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f4f4f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2937;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr><td style="background:#6366F1;background-image:linear-gradient(135deg,#A855F7,#6366F1 50%,#06B6D4);padding:22px 28px;">
          <span style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-0.5px;">${escapeHtml(company || 'HRez')}</span>
        </td></tr>
        <tr><td style="padding:28px 28px 8px 28px;">
          <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${accent}1a;color:${accent};font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;">${label}</span>
        </td></tr>
        <tr><td style="padding:12px 28px 12px 28px;font-size:15px;">${paragraphs}</td></tr>
        <tr><td style="padding:16px 28px 24px 28px;border-top:1px solid #eef0f3;font-size:12px;color:#9ca3af;">
          Sent with HRez on behalf of ${escapeHtml(company || 'the hiring team')}.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

/** Send a 6-digit sign-in code to a recruiter. */
export async function sendOtpEmail(to, code) {
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  const html = `<!doctype html>
<html><body style="margin:0;padding:0;background:#f4f4f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f2937;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr><td style="background:#6366F1;background-image:linear-gradient(135deg,#A855F7,#6366F1 50%,#06B6D4);padding:20px 28px;">
          <span style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-0.5px;">HRez</span>
        </td></tr>
        <tr><td style="padding:28px;">
          <p style="margin:0 0 8px 0;font-size:15px;">Your sign-in code is:</p>
          <p style="margin:0 0 20px 0;font-size:34px;font-weight:800;letter-spacing:6px;color:#4F46E5;">${spaced}</p>
          <p style="margin:0;font-size:13px;color:#6b7280;line-height:1.6;">It expires in 10 minutes. If you didn't try to sign in to HRez, you can ignore this email.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  await deliver({
    fromName: 'HRez',
    to,
    subject: `${spaced} is your HRez sign-in code`,
    text: `Your HRez sign-in code is ${spaced}. It expires in 10 minutes. If you didn't try to sign in, ignore this email.`,
    html,
  });
}

/**
 * Send one candidate email.
 * @param {{ to: string, subject: string, bodyText: string, kind: 'selected'|'rejected', company: string, senderName: string, replyTo?: string }} msg
 */
export async function sendCandidateEmail({ to, subject, bodyText, kind, company, senderName, replyTo }) {
  const cfg = mailConfig();
  const fromName = (senderName ? `${senderName} · ${company || cfg.fromName}` : cfg.fromName).replace(/["<>\r\n]/g, '');
  return deliver({
    fromName: fromName.slice(0, 120),
    to,
    replyTo: replyTo || undefined,
    subject: subject.replace(/[\r\n]+/g, ' ').slice(0, 200),
    text: bodyText,
    html: renderHtml({ bodyText, kind, company }),
  });
}
