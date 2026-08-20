import { CheckCircle2, XCircle, FileText, Sparkles, Building, GraduationCap, Briefcase } from 'lucide-react';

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

export default function CandidateCard({ candidate, result, rank }) {
  const verdictKey = result?.verdict || 'Maybe';
  const verdict = VERDICT_MAP[verdictKey] || VERDICT_MAP['Maybe'];

  return (
    <div
      className="candidate-card"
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{
            width: 36, height: 36, borderRadius: '50%',
            background: rank === 1 ? '#0a0a0a' : '#f0f0f0',
            color: rank === 1 ? '#fff' : '#555',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 14, fontWeight: 700, flexShrink: 0,
          }}>
            #{rank}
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

        {/* Score ring */}
        {result && <ScoreRing score={result.score} />}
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
        </div>
      )}

      {/* Candidate Summary */}
      {candidate.summary && (
        <p style={{ fontSize: 14, color: '#444', lineHeight: 1.5, margin: '14px 0 16px 0' }}>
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
              <span key={i} className="skill-tag" style={{ background: '#f8f8f8', border: '1px solid #e0e0e0', fontWeight: 500 }}>
                {s}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Experience preview if any */}
      {candidate.experience?.length > 0 && (
        <div style={{ marginTop: 16, padding: '12px 16px', background: '#fafafa', borderRadius: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#555', marginBottom: 6 }}>
            <Briefcase size={14} /> Relevant Experience
          </div>
          {candidate.experience.slice(0, 2).map((exp, i) => (
            <div key={i} style={{ fontSize: 13, marginBottom: i < candidate.experience.length - 1 ? 6 : 0 }}>
              <strong>{exp.role}</strong> {exp.company && <span>@ {exp.company}</span>} <span style={{ color: '#888', fontSize: 12 }}>({exp.duration})</span>
            </div>
          ))}
        </div>
      )}

      {/* LLM Strengths & Gaps Analysis */}
      {result && (
        <div style={{ marginTop: 20, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
          {/* Strengths */}
          <div style={{ background: '#f6fbf8', border: '1px solid #d4edd9', borderRadius: 16, padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#0a6640', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              <CheckCircle2 size={15} /> Key Strengths ({result.strengths?.length || 0})
            </div>
            <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>
              {result.strengths?.map((str, i) => (
                <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, color: '#1e4620', paddingBottom: 6 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#0a6640', marginTop: 6, flexShrink: 0 }} />
                  <span>{str}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Gaps */}
          <div style={{ background: '#fdf7f7', border: '1px solid #f8d7da', borderRadius: 16, padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#8b1a1a', marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              <XCircle size={15} /> Missing / Gaps ({result.gaps?.length || 0})
            </div>
            <ul style={{ margin: 0, paddingLeft: 0, listStyle: 'none' }}>
              {result.gaps?.length > 0 ? (
                result.gaps.map((gap, i) => (
                  <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, color: '#58151c', paddingBottom: 6 }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#8b1a1a', marginTop: 6, flexShrink: 0 }} />
                    <span>{gap}</span>
                  </li>
                ))
              ) : (
                <li style={{ fontSize: 13, color: '#0a6640', fontStyle: 'italic' }}>No significant gaps identified.</li>
              )}
            </ul>
          </div>
        </div>
      )}

      {/* LLM Justification */}
      {result?.justification && (
        <div style={{
          marginTop: 18,
          padding: '16px 20px',
          background: 'var(--gray-100)',
          borderRadius: 'var(--radius-md)',
          fontSize: 13.5,
          lineHeight: 1.6,
          color: '#222',
          borderLeft: '3px solid #0a0a0a'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: '#666', marginBottom: 6 }}>
            <Sparkles size={13} /> Gemini Recruiter Evaluation Justification
          </div>
          "{result.justification}"
        </div>
      )}
    </div>
  );
}
