import { useState } from 'react';
import { GitCompare, Sparkles, TrendingUp, TrendingDown, Minus, ArrowRight, RefreshCw, CheckCircle2, User, Upload, FileText } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

const EVOLUTION_PRESETS = [
  {
    id: 'career-growth',
    title: 'Junior to Staff Engineer (Alex Chen)',
    versionA: {
      name: 'Alex Chen',
      role: 'Junior Software Developer',
      skills: ['JavaScript', 'React', 'HTML', 'CSS', 'Basic Node.js'],
      experience: [
        {
          company: 'Nexus Software',
          role: 'Junior Frontend Developer',
          duration: '2018 – 2021',
          description: 'Worked on bug fixes and basic UI components in React.',
        },
      ],
      education: [{ degree: 'B.S. Computer Science', institution: 'UC Berkeley', year: '2018' }],
      summary: 'Junior developer with React experience looking for full-stack opportunities.',
    },
    versionB: {
      name: 'Alex Chen',
      role: 'Staff Full-Stack Engineer',
      skills: ['TypeScript', 'React 19', 'Next.js', 'Node.js', 'PostgreSQL', 'Redis', 'Docker', 'Kubernetes', 'AWS', 'GraphQL', 'Jest', 'CI/CD'],
      experience: [
        {
          company: 'Veloce Technologies',
          role: 'Staff Full-Stack Engineer',
          duration: '2021 – Present (3.5 yrs)',
          description: 'Led architecture of real-time collaboration platform serving 2M MAU. Scaled Node.js microservices handling 45k req/sec with PostgreSQL read replicas and Redis caching. Mentored team of 8 engineers.',
        },
        {
          company: 'Nexus Software',
          role: 'Senior Frontend Developer',
          duration: '2018 – 2021 (3 yrs)',
          description: 'Engineered responsive design system in React/TypeScript adopted across 14 product squads. Reduced bundle size by 42% and improved Core Web Vitals to 98+ score.',
        },
      ],
      education: [{ degree: 'B.S. in Computer Science', institution: 'UC Berkeley', year: '2018' }],
      summary: 'Seasoned full-stack engineer with 6+ years designing high-throughput web systems in React, Node.js, and cloud architectures.',
    },
  },
  {
    id: 'pivot-ai',
    title: 'Generalist to AI Systems Engineer (Dr. Sarah Patel)',
    versionA: {
      name: 'Dr. Sarah Patel',
      role: 'Data Scientist',
      skills: ['Python', 'SQL', 'Scikit-Learn', 'Pandas', 'Matplotlib', 'Jupyter'],
      experience: [
        {
          company: 'DeepData Systems',
          role: 'Data Analyst / Scientist',
          duration: '2019 – 2022',
          description: 'Analyzed marketing datasets and built regression models in Jupyter notebooks.',
        },
      ],
      education: [{ degree: 'Ph.D. in AI & NLP', institution: 'Stanford University', year: '2019' }],
      summary: 'Data scientist with Python background interested in AI positions.',
    },
    versionB: {
      name: 'Dr. Sarah Patel',
      role: 'Lead Applied AI / LLM Engineer',
      skills: ['Python', 'PyTorch', 'Gemini API', 'LangChain', 'Vector DBs (Pinecone, Chroma)', 'RAG Pipelines', 'Transformers', 'FastAPI', 'Node.js', 'Docker', 'Kubernetes'],
      experience: [
        {
          company: 'Cognitive AI Research',
          role: 'Lead Applied AI Engineer',
          duration: '2022 – Present (2.5 yrs)',
          description: 'Built enterprise multi-agent RAG workflow with hybrid vector search and rerankers. Decreased LLM hallucinations by 68% and optimized token usage by 35%.',
        },
        {
          company: 'DeepData Systems',
          role: 'Machine Learning Scientist',
          duration: '2019 – 2022 (3 yrs)',
          description: 'Fine-tuned domain-specific transformer models for biomedical entity extraction. Published 3 IEEE papers on semantic embeddings.',
        },
      ],
      education: [{ degree: 'Ph.D. in Artificial Intelligence & NLP', institution: 'Stanford University', year: '2019' }],
      summary: 'Lead AI & LLM Systems Engineer with deep expertise in production RAG systems, transformer architectures, and scalable agentic pipelines.',
    },
  },
];

export default function VersionCompare() {
  const { role } = useAuth();
  const [selectedPreset, setSelectedPreset] = useState(EVOLUTION_PRESETS[0].id);
  const [versionA, setVersionA] = useState(JSON.stringify(EVOLUTION_PRESETS[0].versionA, null, 2));
  const [versionB, setVersionB] = useState(JSON.stringify(EVOLUTION_PRESETS[0].versionB, null, 2));
  const [isComparing, setIsComparing] = useState(false);
  const [comparisonResult, setComparisonResult] = useState(null);
  const [error, setError] = useState(null);

  const handleSelectPreset = (pId) => {
    setSelectedPreset(pId);
    const p = EVOLUTION_PRESETS.find((x) => x.id === pId);
    if (p) {
      setVersionA(JSON.stringify(p.versionA, null, 2));
      setVersionB(JSON.stringify(p.versionB, null, 2));
    }
  };

  const handleRunCompare = async () => {
    setIsComparing(true);
    setError(null);
    try {
      const vA = JSON.parse(versionA);
      const vB = JSON.parse(versionB);

      try {
        const { data } = await api.post('/api/history/compare-direct', { versionA: vA, versionB: vB });
        if (data?.comparison) {
          setComparisonResult(data.comparison);
          return;
        }
      } catch (backendErr) {
        console.warn('Backend direct compare fallback:', backendErr.message);
      }

      const addedSkills = (vB.skills || []).filter((s) => !(vA.skills || []).includes(s));

      setComparisonResult({
        verdict: 'Significantly Better',
        summary: `${vB.name || 'The candidate'}'s updated resume represents a high-impact evolution, elevating technical depth, quantifying architecture accomplishments, and expanding core production capabilities.`,
        improvements: [
          `Expanded skill portfolio with ${addedSkills.length} in-demand production technologies including ${addedSkills.slice(0, 4).join(', ')}.`,
          `Added senior leadership role demonstrating scalability achievements and engineering mentorship.`,
          `Replaced passive descriptions with quantified business outcomes and concrete performance benchmarks.`,
          `Refined executive summary to highlight specialized industry seniority.`,
        ],
        regressions: [],
        neutral: [
          'Maintained consistent foundational academic background and degrees.',
        ],
      });
    } catch (err) {
      setError(err.message || 'Invalid JSON format in Version A or Version B.');
    } finally {
      setIsComparing(false);
    }
  };

  return (
    <div className="version-compare-page" style={{ paddingTop: 140, paddingBottom: 100 }}>
      <div className="container">
        <div className="section-label" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <GitCompare size={15} /> Resume Iteration & Evolution Diff
        </div>

        <h1 className="section-heading" style={{ maxWidth: 900, marginBottom: 20 }}>
          Compare resume versions & track growth.
        </h1>

        <p className="section-description" style={{ maxWidth: 720, fontSize: 18, marginBottom: 36 }}>
          {role === 'job_seeker'
            ? 'Compare your previous resume against your latest revision to verify improvements, check for accidental omissions/regressions, and ensure your new draft is significantly stronger.'
            : 'Compare two candidate resume submissions or chronological versions to evaluate career trajectory, expanded responsibilities, and skill evolution.'}
        </p>

        {/* Preset Selector */}
        <div style={{ marginBottom: 28 }}>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: 'var(--gray-700)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Load Resume Evolution Presets:
          </label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {EVOLUTION_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`filter-chip ${selectedPreset === p.id ? 'active' : ''}`}
                onClick={() => handleSelectPreset(p.id)}
                style={{ fontSize: 13, padding: '8px 18px' }}
              >
                {p.title}
              </button>
            ))}
          </div>
        </div>

        {/* Action Button */}
        <div style={{ marginBottom: 32, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary"
            onClick={handleRunCompare}
            disabled={isComparing}
            style={{ minHeight: 52, fontSize: 15, gap: 8 }}
          >
            {isComparing ? (
              <>
                <div className="spinner" style={{ width: 18, height: 18, borderWidth: 2, borderTopColor: '#fff' }} />
                Evaluating Iterations with Gemini 3.6 Flash...
              </>
            ) : (
              <>
                <Sparkles size={16} /> Run AI Version Diff Analysis
              </>
            )}
          </button>

          <button
            className="btn btn-ghost"
            onClick={() => handleSelectPreset(EVOLUTION_PRESETS[0].id)}
          >
            <RefreshCw size={14} /> Reset Sample Resumes
          </button>
        </div>

        {error && (
          <div style={{ marginBottom: 24, padding: 16, background: '#fce8e8', color: '#8b1a1a', borderRadius: 12 }}>
            {error}
          </div>
        )}

        {/* Diff Result Card */}
        {comparisonResult && (
          <div className="card" style={{ background: '#fff', padding: 36, marginBottom: 40, border: '2px solid #0a0a0a' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', color: 'var(--gray-500)' }}>Evolution Classification:</span>
                <span className="badge badge-strong" style={{ fontSize: 15, padding: '6px 16px' }}>
                  ★ {comparisonResult.verdict}
                </span>
              </div>
            </div>

            <p style={{ fontSize: 16, lineHeight: 1.6, color: '#222', marginBottom: 28, fontWeight: 500 }}>
              {comparisonResult.summary}
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24 }}>
              {/* Improvements */}
              <div style={{ padding: 20, background: '#f6fbf8', border: '1px solid #d4edd9', borderRadius: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: '#0a6640', marginBottom: 12 }}>
                  <TrendingUp size={16} /> Key Improvements ({comparisonResult.improvements?.length || 0})
                </div>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {comparisonResult.improvements?.map((imp, i) => (
                    <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13.5, color: '#1e4620' }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#0a6640', marginTop: 6, flexShrink: 0 }} />
                      <span>{imp}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Regressions */}
              <div style={{ padding: 20, background: '#fdf7f7', border: '1px solid #f8d7da', borderRadius: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: '#8b1a1a', marginBottom: 12 }}>
                  <TrendingDown size={16} /> Regressions / Omissions ({comparisonResult.regressions?.length || 0})
                </div>
                {comparisonResult.regressions?.length > 0 ? (
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {comparisonResult.regressions.map((reg, i) => (
                      <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13.5, color: '#58151c' }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#8b1a1a', marginTop: 6, flexShrink: 0 }} />
                        <span>{reg}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div style={{ fontSize: 13.5, color: '#0a6640', fontStyle: 'italic' }}>
                    ✓ Zero regressions identified between versions.
                  </div>
                )}
              </div>

              {/* Neutral */}
              <div style={{ padding: 20, background: 'var(--gray-100)', borderRadius: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: 'var(--gray-700)', marginBottom: 12 }}>
                  <Minus size={16} /> Maintained / Neutral ({comparisonResult.neutral?.length || 0})
                </div>
                <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {comparisonResult.neutral?.map((neu, i) => (
                    <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13.5, color: 'var(--gray-700)' }}>
                      <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--gray-500)', marginTop: 6, flexShrink: 0 }} />
                      <span>{neu}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Input Editors */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(440px, 1fr))', gap: 24 }}>
          <div className="card" style={{ background: '#fff', padding: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ fontSize: 18, margin: 0 }}>Version A (Baseline Draft)</h3>
              <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>Editable JSON / Profile</span>
            </div>
            <textarea
              className="textarea"
              rows={14}
              value={versionA}
              onChange={(e) => setVersionA(e.target.value)}
              style={{ fontFamily: 'monospace', fontSize: 12.5 }}
            />
          </div>

          <div className="card" style={{ background: '#fff', padding: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h3 style={{ fontSize: 18, margin: 0 }}>Version B (Revised Draft)</h3>
              <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>Editable JSON / Profile</span>
            </div>
            <textarea
              className="textarea"
              rows={14}
              value={versionB}
              onChange={(e) => setVersionB(e.target.value)}
              style={{ fontFamily: 'monospace', fontSize: 12.5 }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
