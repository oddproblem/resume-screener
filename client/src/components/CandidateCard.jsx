import { useState } from 'react';
import { CheckCircle2, XCircle, Briefcase, AlertTriangle, Radar, MailCheck, MailX, Check } from 'lucide-react';
import OsintPanel from './OsintPanel';

const VERDICT_MAP = {
  'Strongly Recommended': { cls: 'badge-strong', label: 'Strongly Recommended', bg: '#e6f4ed', color: '#0a6640' },
  'Recommended':          { cls: 'badge-rec',    label: 'Recommended',          bg: '#e8f0fb', color: '#1a4f99' },
  'Maybe':                { cls: 'badge-maybe',  label: 'Maybe / Consider',     bg: '#fdf3d0', color: '#7a5800' },
  'Not Recommended':      { cls: 'badge-no',     label: 'Not Recommended',      bg: '#fce8e8', color: '#8b1a1a' },
};

const SCORE_COLOR = (s) => {
  if (s >= 8.5) return '#0a6640';
  if (s >= 6.5) return '#1a4f99';
  if (s >= 4.5) return '#b8860b';
  return '#8b1a1a';
};

export function ScoreRing({ score }) {
  const r = 28;
  const circ = 2 * Math.PI * r;
  const clampedScore = Math.max(0, Math.min(10, score || 0));
  const offset = circ - (clampedScore / 10) * circ;
  const color = SCORE_COLOR(clampedScore);

  return (
    <div className="score-ring" style={{ width: 68, height: 68 }}>
      <svg width="68" height="68" viewBox="0 0 68 68">
        <circle className="score-ring-track" cx="34" cy="34" r={r} />
        <circle
          className="score-ring-fill"
          cx="34" cy="34" r={r}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          stroke={color}
          strokeWidth="6"
        />
      </svg>
      <div className="score-ring-text">
        <span style={{ color, fontSize: 19 }}>{clampedScore}</span>
        <small style={{ fontSize: 9 }}>/ 10</small>
      </div>
    </div>
  );
}

export default function CandidateCard({
  candidate,
  result,
  rank,
  tied = false,
  duplicates = [],
  selectable = false,
  selected = false,
  onToggleSelect,
  mailInfo = null,
}) {
  const verdictKey = result?.verdict || 'Maybe';
  const verdict = VERDICT_MAP[verdictKey] || VERDICT_MAP['Maybe'];
  const [showDuplicates, setShowDuplicates] = useState(false);
  const hasDuplicates = duplicates.length > 0;
  const [showOsint, setShowOsint] = useState(false);

  return (
    <div
      className={`candidate-card ${selected ? 'candidate-card-selected' : ''}`}
      id={`candidate-${candidate._id || candidate.fileName}`}
      style={{
        border: '1px solid var(--border)',
        borderRadius: 24,
        background: '#fff',
        padding: '32px',
        boxShadow: '0 4px 24px rgba(0,0,0,0.03)',
        transition: 'all 0.3s ease',
        position: 'relative'
      }}
    >
      {/* Header */}
      <div className="candidate-card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
          <button
            type="button"
            className={`select-check ${selected ? 'checked' : ''}`}
            role="checkbox"
            aria-checked={selected}
            aria-label={`Move ${candidate.name || 'candidate'} to the next round`}
            disabled={!selectable}
            onClick={onToggleSelect}
            title={selectable ? (selected ? 'Selected for the next round' : 'Select for the next round') : 'Only candidates saved on the server can be emailed'}
          >
            {selected && <Check size={16} strokeWidth={3} />}
          </button>
          <div style={{
            width: 36, height: 36, borderRadius: '50%',
            background: rank === 1 ? '#0a0a0a' : '#f0f0f0',
            color: rank === 1 ? '#fff' : '#555',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 14, fontWeight: 700, flexShrink: 0,
          }}>
            <span title={tied ? 'Same score as another candidate: shared rank' : undefined}>#{rank}{tied ? '=' : ''}</span>
          </div>

          <div className="candidate-card-meta">
            <h3 style={{ fontSize: 22, fontWeight: 700, margin: 0, letterSpacing: '-0.03em' }}>
              {candidate.name || candidate.fileName}
            </h3>
            <p style={{ margin: '4px 0 0 0', fontSize: 13, color: 'var(--gray-500)' }}>
              {candidate.email && <span>{candidate.email} · </span>}
              <span>{candidate.fileName}</span>
              {candidate.ocrUsed && (
                <span style={{ marginLeft: 6, padding: '2px 8px', background: '#f5f5f5', borderRadius: 999, fontSize: 11, fontWeight: 600, color: '#666' }}>
                  🔍 OCR Scanned
                </span>
              )}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
        {/* Duplicate Warning Badge */}
        {hasDuplicates && (
          <button
            onClick={(e) => { e.stopPropagation(); setShowDuplicates(!showDuplicates); }}
            title={`Potential duplicate detected — ${duplicates.length} similar profile(s)`}
            style={{
              background: '#fff3cd',
              border: '2px solid #ffc107',
              borderRadius: 12,
              padding: '6px 12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              fontWeight: 700,
              color: '#856404',
              transition: 'all 0.2s ease',
              boxShadow: showDuplicates ? '0 0 0 3px rgba(255,193,7,0.3)' : 'none',
            }}
          >
            <AlertTriangle size={14} />
            {duplicates.length} Similar
          </button>
        )}

        {/* Score ring */}
        {result && <ScoreRing score={result.score} />}
        </div>
      </div>

      {/* Verdict & Summary */}
      {result && (
        <div style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span className={`badge ${verdict.cls}`} style={{ fontSize: 13, padding: '6px 14px' }}>
            {verdict.label}
          </span>
          <span style={{ fontSize: 13, color: 'var(--gray-500)' }}>
            Fit Score: <strong style={{ color: SCORE_COLOR(result.score) }}>{result.score}/10</strong>
          </span>
          {result.fallback && (
            <span className="osint-pill osint-pill-warn" title="The AI model was unavailable, so this score is a keyword-based estimate">
              Offline estimate
            </span>
          )}
          {result.injection?.flagged && (
            <span
              className="osint-pill osint-pill-bad"
              title={`This resume contains text aimed at the AI screener, e.g. "${result.injection.findings?.[0]?.snippet || ''}". The score was not adjusted; review it manually.`}
            >
              Instructions to the AI found in resume
            </span>
          )}
          {mailInfo && (
            <span
              className={`osint-pill ${mailInfo.status === 'failed' ? 'osint-pill-bad' : mailInfo.kind === 'selected' ? 'osint-pill-good' : 'osint-pill-muted'}`}
              title={mailInfo.at ? `Emailed ${new Date(mailInfo.at).toLocaleString()}` : undefined}
            >
              {mailInfo.status === 'failed' ? <MailX size={12} /> : <MailCheck size={12} />}
              {mailInfo.status === 'failed' ? 'Email failed' : mailInfo.kind === 'selected' ? 'Next-round email sent' : 'Regret email sent'}
            </span>
          )}
        </div>
      )}

      {/* Candidate Summary */}
      {candidate.summary && (
        <p className="candidate-summary-text" style={{ fontSize: 14, color: 'var(--black)', opacity: 0.9, lineHeight: 1.6, margin: '14px 0 16px 0' }}>
          {candidate.summary}
        </p>
      )}

      {/* Skills */}
      {candidate.skills?.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--gray-500)', marginBottom: 8 }}>
            Extracted Skills ({candidate.skills.length})
          </div>
          <div className="candidate-card-skills" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {candidate.skills.map((s, i) => (
              <span key={i} className="skill-tag" style={{ fontWeight: 500 }}>
                {s}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Experience preview if any */}
      {candidate.experience?.length > 0 && (
        <div className="candidate-experience-box" style={{ marginTop: 16, padding: '14px 18px', background: 'var(--card-subtle-bg)', border: '1px solid var(--border)', borderRadius: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--gray-500)', marginBottom: 8 }}>
            <Briefcase size={14} /> Relevant Experience
          </div>
          {candidate.experience.slice(0, 2).map((exp, i) => (
            <div key={i} style={{ fontSize: 13.5, color: 'var(--black)', marginBottom: i < candidate.experience.length - 1 ? 6 : 0, lineHeight: 1.4 }}>
              <strong>{exp.role}</strong> {exp.company && <span>@ {exp.company}</span>} <span style={{ color: 'var(--gray-500)', fontSize: 12 }}>({exp.duration})</span>
            </div>
          ))}
        </div>
      )}

      {/* LLM Strengths & Gaps Analysis */}
      {result && (
        <div style={{ marginTop: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
          {/* Strengths */}
          <div className="candidate-strengths-box" style={{ borderRadius: 16, padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--c-strong)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              <CheckCircle2 size={15} /> Key Strengths ({result.strengths?.length || 0})
            </div>
            <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>
              {result.strengths?.map((str, i) => (
                <li key={i} className="strength-item" style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, paddingBottom: 6 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--c-strong)', marginTop: 6, flexShrink: 0 }} />
                  <span>{str}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Gaps */}
          <div className="candidate-gaps-box" style={{ borderRadius: 16, padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--c-no)', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              <XCircle size={15} /> Missing / Gaps ({result.gaps?.length || 0})
            </div>
            <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>
              {result.gaps?.length > 0 ? (
                result.gaps.map((gap, i) => (
                  <li key={i} className="gap-item" style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, paddingBottom: 6 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--c-no)', marginTop: 6, flexShrink: 0 }} />
                    <span>{gap}</span>
                  </li>
                ))
              ) : (
                <li style={{ fontSize: 13, color: 'var(--c-strong)', fontStyle: 'italic' }}>No significant gaps identified.</li>
              )}
            </ul>
          </div>
        </div>
      )}

      {/* LLM Justification */}
      {result?.justification && (
        <div className="candidate-justification-box" style={{
          marginTop: 18,
          padding: '16px 20px',
          background: 'var(--card-subtle-bg)',
          borderRadius: 'var(--radius-md)',
          fontSize: 13.5,
          lineHeight: 1.6,
          color: 'var(--black)',
          border: '1px solid var(--border)'
        }}>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--gray-500)', marginBottom: 6 }}>
            AI Recruiter Evaluation Justification
          </div>
          "{result.justification}"
        </div>
      )}

      {/* OSINT background check */}
      <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          className={`btn btn-sm ${showOsint ? 'btn-secondary' : 'btn-ghost'}`}
          onClick={() => setShowOsint((v) => !v)}
          disabled={!selectable}
          title={selectable ? 'Check public sources: resume links, GitHub, email, usernames' : 'Only candidates saved on the server can be checked'}
        >
          <Radar size={14} /> {showOsint ? 'Hide background check' : 'Background check'}
        </button>
      </div>
      {showOsint && selectable && <OsintPanel candidateId={String(candidate._id)} />}

      {/* Duplicate / Similar Profile Detail Panel */}
      {hasDuplicates && showDuplicates && (
        <div className="candidate-duplicate-panel" style={{
          marginTop: 18,
          padding: '18px 20px',
          borderRadius: 16,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <AlertTriangle size={16} color="#d97706" />
            <span style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Potential Duplicate Profiles Detected
            </span>
          </div>

          <p style={{ fontSize: 13, lineHeight: 1.5, margin: '0 0 14px 0' }}>
            Deep analysis across skills, experience, education, and profile text found high similarity with the following candidate(s). This may indicate the same person applying from different accounts.
          </p>

          {duplicates.map((dup, i) => (
            <div key={dup.matchId || i} className="candidate-duplicate-match-card" style={{
              padding: '14px 16px',
              borderRadius: 12,
              marginBottom: i < duplicates.length - 1 ? 10 : 0,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <span style={{ fontWeight: 700, fontSize: 15 }}>
                  {dup.matchName}
                </span>
                <span style={{
                  padding: '4px 12px',
                  background: dup.score >= 0.7 ? '#fecaca' : '#fef3c7',
                  color: dup.score >= 0.7 ? '#991b1b' : '#92400e',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 700,
                }}>
                  {Math.round(dup.score * 100)}% Similar
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
                {Object.entries(dup.breakdown || {}).map(([key, val]) => (
                  <div key={key} style={{ fontSize: 12 }}>
                    <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>{key}:</span>{' '}
                    <span style={{
                      fontWeight: 700,
                      color: val >= 0.6 ? '#dc2626' : val >= 0.3 ? '#d97706' : '#16a34a',
                    }}>
                      {Math.round(val * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
