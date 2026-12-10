import { useEffect, useState } from 'react';
import { Radar, RefreshCw, Link2, Mail, Users, Sparkles, ExternalLink, AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';
import api from '../api/client';
import { useScreening } from '../context/ScreeningContext';

const LINK_STYLE = {
  live: { label: 'Live', cls: 'osint-pill-good' },
  dead: { label: 'Dead link', cls: 'osint-pill-bad' },
  unverifiable: { label: 'Blocks bots', cls: 'osint-pill-muted' },
  unreachable: { label: 'Unreachable', cls: 'osint-pill-warn' },
  blocked: { label: 'Blocked (private address)', cls: 'osint-pill-bad' },
};

const EMAIL_VERDICT = {
  'deliverable-domain': { label: 'Domain accepts mail', cls: 'osint-pill-good' },
  'no-mail-server': { label: 'No mail server (MX)', cls: 'osint-pill-bad' },
  disposable: { label: 'Disposable address', cls: 'osint-pill-bad' },
  invalid: { label: 'Invalid format', cls: 'osint-pill-bad' },
  placeholder: { label: 'Sample / placeholder', cls: 'osint-pill-muted' },
  missing: { label: 'No email on resume', cls: 'osint-pill-muted' },
  error: { label: 'Check failed', cls: 'osint-pill-warn' },
};

const TRUST_CLS = { High: 'osint-pill-good', Medium: 'osint-pill-warn', Low: 'osint-pill-bad', 'Insufficient data': 'osint-pill-muted' };

function Section({ icon: Icon, title, children }) {
  return (
    <div className="osint-section">
      <div className="osint-section-title"><Icon size={14} /> {title}</div>
      {children}
    </div>
  );
}

function List({ items, icon: Icon, color }) {
  if (!items?.length) return <div className="osint-empty">None</div>;
  return (
    <ul className="osint-list">
      {items.map((t, i) => (
        <li key={i}><Icon size={13} color={color} style={{ flexShrink: 0, marginTop: 3 }} /> <span>{t}</span></li>
      ))}
    </ul>
  );
}

export default function OsintPanel({ candidateId }) {
  const { osintReports, setOsintReports } = useScreening();
  const report = osintReports[candidateId];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [consent, setConsent] = useState(false); // DPDP: off by default, confirmed for each run

  // Load a previously saved report once
  useEffect(() => {
    if (report !== undefined) return;
    let cancelled = false;
    api.get(`/api/osint/${candidateId}`)
      .then(({ data }) => { if (!cancelled) setOsintReports((p) => ({ ...p, [candidateId]: data.report })); })
      .catch(() => { if (!cancelled) setOsintReports((p) => ({ ...p, [candidateId]: null })); });
    return () => { cancelled = true; };
  }, [candidateId, report, setOsintReports]);

  const run = async () => {
    if (!consent) {
      setError('Confirm the candidate was told about (and agreed to) this check before running it.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data } = await api.post(`/api/osint/${candidateId}`, { consent: true });
      setConsent(false); // consent is confirmed per run
      setOsintReports((p) => ({ ...p, [candidateId]: data.report }));
    } catch (e) {
      setError(e.response?.data?.error || e.message);
    } finally {
      setLoading(false);
    }
  };

  const gh = report?.github;
  const em = report?.email;

  return (
    <div className="osint-panel">
      <div className="osint-head">
        <div>
          <div className="osint-title"><Radar size={16} /> OSINT Background Check</div>
          <div className="osint-sub">
            Public sources only: resume links, GitHub, email records and developer-site handles.
            {report?.checkedAt && <> Last run {new Date(report.checkedAt).toLocaleString()}.</>}
          </div>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={run} disabled={loading || !consent}>
          {loading ? <><div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> Checking…</> : <><RefreshCw size={13} /> {report ? 'Re-run' : 'Run check'}</>}
        </button>
      </div>

      <label className="osint-sub" style={{ display: 'flex', alignItems: 'flex-start', gap: 8, margin: '8px 0', cursor: 'pointer' }}>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={loading} />
        <span>The candidate has been told about this background check and has agreed to it (required under India&apos;s DPDP Act 2023; asked again for every run). Reports are deleted automatically after the retention period.</span>
      </label>

      {error && <div className="osint-error">{error}</div>}

      {report === undefined && !loading && <div className="osint-empty">Loading…</div>}
      {report === null && !loading && (
        <div className="osint-empty">No check run yet. It takes about 10–20 seconds.</div>
      )}

      {report && (
        <>
          {/* AI summary first: it is the takeaway */}
          <Section icon={Sparkles} title="AI consistency summary">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <span className={`osint-pill ${TRUST_CLS[report.ai?.trustLevel] || 'osint-pill-muted'}`}>Trust: {report.ai?.trustLevel}</span>
            </div>
            <p className="osint-text">{report.ai?.summary}</p>
            <div className="osint-grid-2">
              <div>
                <div className="osint-mini-title">Supported by public data</div>
                <List items={report.ai?.matches} icon={CheckCircle2} color="var(--c-strong)" />
              </div>
              <div>
                <div className="osint-mini-title">Red flags</div>
                <List items={report.ai?.redFlags} icon={AlertTriangle} color="var(--c-no)" />
              </div>
            </div>
            {report.ai?.followUps?.length > 0 && (
              <>
                <div className="osint-mini-title" style={{ marginTop: 10 }}>Questions to ask</div>
                <List items={report.ai.followUps} icon={HelpCircle} color="var(--gray-500)" />
              </>
            )}
          </Section>

          <div className="osint-grid-2">
            <Section icon={Link2} title={`Resume links (${report.linksFound})`}>
              {report.links?.length ? (
                <ul className="osint-list">
                  {report.links.map((l) => (
                    <li key={l.url} style={{ justifyContent: 'space-between' }}>
                      <a href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="osint-link">
                        <strong>{l.platform}</strong> {l.handle ? `@${l.handle}` : new URL(l.url).hostname} <ExternalLink size={11} />
                      </a>
                      <span className={`osint-pill ${LINK_STYLE[l.status]?.cls || 'osint-pill-muted'}`}>{LINK_STYLE[l.status]?.label || l.status}</span>
                    </li>
                  ))}
                </ul>
              ) : <div className="osint-empty">No links found in the resume text.</div>}
            </Section>

            <Section icon={Mail} title="Email">
              {em?.email ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {em.gravatar?.found && <img src={em.gravatar.url} alt="" width={36} height={36} style={{ borderRadius: '50%' }} />}
                    <code className="osint-code">{em.email}</code>
                    <span className={`osint-pill ${EMAIL_VERDICT[em.verdict]?.cls || 'osint-pill-muted'}`}>{EMAIL_VERDICT[em.verdict]?.label || em.verdict}</span>
                  </div>
                  <div className="osint-facts">
                    {em.freeProvider !== undefined && <span>{em.freeProvider ? 'Free provider' : 'Custom / work domain'}</span>}
                    {em.mxRecords?.length > 0 && <span>MX: {em.mxRecords[0]}</span>}
                    {em.gravatar && <span>Gravatar: {em.gravatar.found ? 'yes' : em.gravatar.found === false ? 'none' : 'unknown'}</span>}
                  </div>
                </>
              ) : <div className="osint-empty">{EMAIL_VERDICT[em?.verdict]?.label || 'No email'}</div>}
            </Section>
          </div>

          <Section icon={Radar} title="GitHub">
            {gh?.found ? (
              <>
                <a href={gh.url} target="_blank" rel="noopener noreferrer nofollow" className="osint-link">
                  <strong>@{gh.username}</strong>{gh.name ? ` · ${gh.name}` : ''} <ExternalLink size={11} />
                </a>
                {gh.bio && <p className="osint-text" style={{ marginTop: 6 }}>{gh.bio}</p>}
                <div className="osint-stats">
                  <div><b>{gh.ownRepos}</b><span>own repos</span></div>
                  <div><b>{gh.totalStars}</b><span>stars</span></div>
                  <div><b>{gh.followers}</b><span>followers</span></div>
                  <div><b>{gh.accountAgeYears ?? '—'}</b><span>years on GitHub</span></div>
                  <div><b>{gh.lastPush ? new Date(gh.lastPush).toLocaleDateString() : '—'}</b><span>last push</span></div>
                </div>
                {gh.topLanguages?.length > 0 && (
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                    {gh.topLanguages.map((l) => <span key={l.language} className="skill-tag">{l.language} · {l.repos}</span>)}
                  </div>
                )}
              </>
            ) : (
              <div className="osint-empty">
                {gh === null ? 'No GitHub link on the resume.' : gh?.found === false ? `GitHub user @${gh.username} does not exist.` : gh?.note || 'Could not check GitHub.'}
              </div>
            )}
          </Section>

          <Section icon={Users} title="Username footprint">
            {report.footprint?.length ? report.footprint.map((f) => (
              <div key={f.handle} style={{ marginBottom: 10 }}>
                <div className="osint-mini-title">@{f.handle}</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {f.sites.map((s) => (
                    <a
                      key={s.site}
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className={`osint-pill ${s.status === 'found' ? 'osint-pill-good' : s.status === 'not-found' ? 'osint-pill-muted' : 'osint-pill-warn'}`}
                      title={s.status === 'found' ? 'A profile with this handle exists (may be a different person)' : s.status}
                    >
                      {s.status === 'found' ? '✓' : s.status === 'not-found' ? '–' : '?'} {s.site}
                    </a>
                  ))}
                </div>
              </div>
            )) : <div className="osint-empty">No profile handles found on the resume to search for.</div>}
            <div className="osint-note">A matching handle on another site is not proof it is the same person.</div>
          </Section>
        </>
      )}

      <div className="osint-note" style={{ marginTop: 4 }}>
        Use this as a signal, not a decision. Depending on where you hire (GDPR, India's DPDP Act, US FCRA), you may need to tell candidates or get their consent before running background checks.
      </div>
    </div>
  );
}
