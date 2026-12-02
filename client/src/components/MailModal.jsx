import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Send, Mail, PartyPopper, HeartHandshake, AlertTriangle, CheckCircle2, XCircle, MinusCircle } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useScreening, isStoredId } from '../context/ScreeningContext';
import { LogoMark } from './Logo';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PLACEHOLDER_RE = /@(example\.(com|org|net)|[^@]+\.(example|test|invalid|localhost))$/i;

const fill = (text, vars) => String(text || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (k in vars ? vars[k] : m));

/** Mirror of the server's recipient checks, so the modal can warn before sending */
function problemFor(c) {
  if (!isStoredId(String(c._id))) return 'Not saved on the server';
  if (!c.email) return 'No email in resume';
  if (!EMAIL_RE.test(c.email)) return 'Invalid email';
  if (PLACEHOLDER_RE.test(c.email)) return 'Sample candidate';
  return null;
}

export default function MailModal({ onClose }) {
  const { user, openSignIn } = useAuth();
  const { results, jobTitle, selectedIds, setMailStatus } = useScreening();

  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState(null);
  const [tab, setTab] = useState('selected');
  const [company, setCompany] = useState(user?.company && user.company !== 'Enterprise HR' ? user.company : '');
  const [senderName, setSenderName] = useState(user?.name && !user.isTest ? user.name : '');
  const [replyTo, setReplyTo] = useState(user?.email || '');
  const [role, setRole] = useState(jobTitle || '');
  const [templates, setTemplates] = useState(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(null);
  const [outcome, setOutcome] = useState(null);

  useEffect(() => {
    api.get('/api/mail/config')
      .then(({ data }) => { setConfig(data); setTemplates(data.defaults); })
      .catch((e) => setConfigError(e.response?.data?.error || e.message));
  }, []);

  // Close on Escape
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !sending && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, sending]);

  const groups = useMemo(() => {
    const all = (results || []).map((r) => r.candidate);
    const selected = all.filter((c) => selectedIds.has(String(c._id)));
    const rejected = all.filter((c) => !selectedIds.has(String(c._id)));
    const split = (list) => ({
      ok: list.filter((c) => !problemFor(c)),
      skipped: list.filter((c) => problemFor(c)).map((c) => ({ c, reason: problemFor(c) })),
    });
    return { selected: split(selected), rejected: split(rejected) };
  }, [results, selectedIds]);

  const toSend = groups.selected.ok.length + groups.rejected.ok.length;
  const vars = (c) => ({
    name: c?.name || 'there',
    role: role || 'the open role',
    company: company || 'our company',
    sender: senderName || 'The Hiring Team',
  });
  const previewCandidate = groups[tab].ok[0] || groups[tab].skipped[0]?.c || { name: 'Candidate Name' };
  const t = templates?.[tab];

  const send = async () => {
    setSending(true);
    setSendError(null);
    try {
      const { data } = await api.post('/api/mail/send', {
        selectedIds: groups.selected.ok.map((c) => String(c._id)),
        rejectedIds: groups.rejected.ok.map((c) => String(c._id)),
        role,
        company,
        senderName,
        replyTo: replyTo.trim() || undefined,
        templates,
      });
      setOutcome(data);
      const now = new Date().toISOString();
      setMailStatus((prev) => {
        const next = { ...prev };
        for (const r of data.results) if (r.status !== 'skipped') next[r.candidateId] = { kind: r.kind, status: r.status, at: now };
        return next;
      });
    } catch (e) {
      // Session expired or signed out in another tab: sign in again, then retry with the same drafts
      if (e.response?.status === 401 && e.response?.data?.code === 'LOGIN_REQUIRED') {
        setSendError('Your sign-in has expired. Sign in again to send.');
        openSignIn('Sign in again to send these emails. Your drafts are kept and sending resumes right after.', () => sendRef.current?.());
      } else {
        setSendError(e.response?.data?.error || e.message);
      }
    } finally {
      setSending(false);
    }
  };
  // Lets the post-sign-in callback call the latest `send` (with the current drafts)
  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; });

  const nameFor = (id) => (results || []).find((r) => String(r.candidate._id) === id)?.candidate?.name || 'Candidate';

  return (
    <div className="modal-backdrop" onClick={() => !sending && onClose()}>
      <div className="modal-card mail-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="mail-modal-title">
        <div className="mail-modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <LogoMark size={36} />
            <div>
              <h3 id="mail-modal-title" style={{ margin: 0, fontSize: 20 }}>Email candidates</h3>
              <div style={{ fontSize: 13, color: 'var(--gray-500)' }}>
                {groups.selected.ok.length} next-round · {groups.rejected.ok.length} regret
                {config && <> · {config.remainingToday} of {config.dailyLimit} sends left today</>}
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={sending} aria-label="Close"><X size={18} /></button>
        </div>

        {configError && <div className="mail-alert mail-alert-bad">{configError}</div>}

        {config && !config.configured && (
          <div className="mail-alert mail-alert-warn">
            <AlertTriangle size={16} style={{ flexShrink: 0 }} />
            <div>
              <strong>Email isn't set up on the server yet.</strong> Set <code>BREVO_API_KEY</code> + <code>MAIL_FROM_EMAIL</code> (or <code>GMAIL_USER</code> + <code>GMAIL_APP_PASSWORD</code>) on the server and restart it. You can still preview the emails here.
            </div>
          </div>
        )}

        {outcome ? (
          <div className="mail-outcome">
            <div className="mail-outcome-summary">
              <div><CheckCircle2 size={18} color="var(--c-strong)" /> <b>{outcome.summary.sent}</b> sent</div>
              <div><MinusCircle size={18} color="var(--gray-500)" /> <b>{outcome.summary.skipped}</b> skipped</div>
              <div><XCircle size={18} color="var(--c-no)" /> <b>{outcome.summary.failed}</b> failed</div>
            </div>
            <ul className="mail-outcome-list">
              {outcome.results.map((r) => (
                <li key={r.candidateId + r.kind}>
                  <span className={`mail-kind mail-kind-${r.kind}`}>{r.kind === 'selected' ? 'Next round' : 'Regret'}</span>
                  <span style={{ fontWeight: 600 }}>{r.name || nameFor(r.candidateId)}</span>
                  <span style={{ color: 'var(--gray-500)', fontSize: 12 }}>{r.email}</span>
                  <span className={`mail-status mail-status-${r.status}`}>{r.status}{r.reason ? ` · ${r.reason}` : ''}</span>
                </li>
              ))}
            </ul>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
              <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>
            </div>
          </div>
        ) : (
          <>
            <div className="mail-fields">
              <label>Role<input className="input" value={role} onChange={(e) => setRole(e.target.value)} placeholder="Senior Full-Stack Engineer" /></label>
              <label>Company<input className="input" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Acme Inc." /></label>
              <label>Sender name<input className="input" value={senderName} onChange={(e) => setSenderName(e.target.value)} placeholder="Priya, Talent Team" /></label>
              <label>Reply-to (optional)<input className="input" type="email" value={replyTo} onChange={(e) => setReplyTo(e.target.value)} placeholder="hiring@acme.com" /></label>
            </div>

            <div className="mail-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'selected'} className={`mail-tab ${tab === 'selected' ? 'active' : ''}`} onClick={() => setTab('selected')}>
                <PartyPopper size={15} /> Next round ({groups.selected.ok.length})
              </button>
              <button type="button" role="tab" aria-selected={tab === 'rejected'} className={`mail-tab ${tab === 'rejected' ? 'active' : ''}`} onClick={() => setTab('rejected')}>
                <HeartHandshake size={15} /> Regret ({groups.rejected.ok.length})
              </button>
            </div>

            {templates && t && (
              <div className="mail-editor">
                <div className="mail-editor-col">
                  <label className="mail-label">Subject</label>
                  <input
                    className="input"
                    value={t.subject}
                    maxLength={200}
                    onChange={(e) => setTemplates((p) => ({ ...p, [tab]: { ...p[tab], subject: e.target.value } }))}
                  />
                  <label className="mail-label" style={{ marginTop: 12 }}>Message</label>
                  <textarea
                    className="textarea"
                    rows={12}
                    maxLength={5000}
                    value={t.body}
                    onChange={(e) => setTemplates((p) => ({ ...p, [tab]: { ...p[tab], body: e.target.value } }))}
                    style={{ fontSize: 13, lineHeight: 1.55 }}
                  />
                  <div className="mail-hint">
                    Placeholders: <code>{'{{name}}'}</code> <code>{'{{role}}'}</code> <code>{'{{company}}'}</code> <code>{'{{sender}}'}</code>
                    <button type="button" className="link-btn" onClick={() => setTemplates((p) => ({ ...p, [tab]: config.defaults[tab] }))}>Reset to default</button>
                  </div>
                </div>

                <div className="mail-editor-col">
                  <label className="mail-label">Preview{previewCandidate?.name ? ` · ${previewCandidate.name}` : ''}</label>
                  <div className="mail-preview">
                    <div className="mail-preview-banner">{company || 'Your company'}</div>
                    <div className="mail-preview-subject">{fill(t.subject, vars(previewCandidate))}</div>
                    <div className="mail-preview-body">{fill(t.body, vars(previewCandidate))}</div>
                  </div>

                  <div className="mail-recipients">
                    <div className="mail-label">Recipients</div>
                    {groups[tab].ok.length === 0 && <div className="osint-empty">Nobody in this group.</div>}
                    {groups[tab].ok.map((c) => (
                      <div key={c._id} className="mail-recipient"><Mail size={12} /> {c.name} <span>{c.email}</span></div>
                    ))}
                    {groups[tab].skipped.map(({ c, reason }) => (
                      <div key={c._id} className="mail-recipient mail-recipient-skip"><MinusCircle size={12} /> {c.name || c.fileName} <span>{reason}: won't be emailed</span></div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {sendError && <div className="mail-alert mail-alert-bad">{sendError}</div>}

            <div className="mail-footer">
              <span style={{ fontSize: 12.5, color: 'var(--gray-500)' }}>
                Everyone you did not tick gets the regret email. Emails go out right away and can't be recalled.
              </span>
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" className="btn btn-ghost" onClick={onClose} disabled={sending}>Cancel</button>
                <button
                  type="button"
                  className="btn btn-mail"
                  onClick={send}
                  disabled={sending || !config?.configured || toSend === 0 || toSend > (config?.remainingToday ?? 0)}
                >
                  {sending ? <><div className="spinner" style={{ width: 16, height: 16, borderWidth: 2, borderTopColor: '#fff' }} /> Sending…</> : <><Send size={15} /> Send {toSend} email{toSend === 1 ? '' : 's'}</>}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
