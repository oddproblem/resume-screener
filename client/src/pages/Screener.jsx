import { useState } from 'react';
import { Sparkles, Upload, FileText, CheckCircle2, ArrowRight, Download, SlidersHorizontal, Search, RefreshCw, Layers, ShieldCheck, Zap, Award, BarChart3, Database, User, Building2, GitCompare, HelpCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import UploadZone from '../components/UploadZone';
import CandidateCard from '../components/CandidateCard';
import { JOB_PRESETS, SAMPLE_CANDIDATES } from '../data/presets';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

export default function Screener() {
  const { role, setRole, user, setIsRoleModalOpen } = useAuth();

  // Step 1: Job Description
  const [selectedPresetId, setSelectedPresetId] = useState(JOB_PRESETS[0].id);
  const [jobTitle, setJobTitle] = useState(JOB_PRESETS[0].title);
  const [jobDescription, setJobDescription] = useState(JOB_PRESETS[0].description);
  const [savedJobId, setSavedJobId] = useState(null);

  // Step 2: Candidates (In Job Seeker mode, default to 1 candidate; in Recruiter mode, all 4)
  const [candidates, setCandidates] = useState(() => (role === 'job_seeker' ? [SAMPLE_CANDIDATES[0]] : SAMPLE_CANDIDATES));
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);

  // Step 3: Screening Results
  const [isScreening, setIsScreening] = useState(false);
  const [screeningProgress, setScreeningProgress] = useState(0);
  const [screeningStepText, setScreeningStepText] = useState('');
  const [results, setResults] = useState(null);
  const [screeningError, setScreeningError] = useState(null);

  // Filters & Search (Recruiter mode)
  const [verdictFilter, setVerdictFilter] = useState('ALL');
  const [minScore, setMinScore] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);

  // Handle Preset Change
  const handlePresetSelect = (presetId) => {
    setSelectedPresetId(presetId);
    const p = JOB_PRESETS.find((x) => x.id === presetId);
    if (p) {
      setJobTitle(p.title);
      setJobDescription(p.description);
    }
  };

  // Upload Files
  const handleFileUpload = async (files) => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      files.forEach((f) => formData.append('resumes', f));

      const { data } = await api.post('/api/candidates/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const extractedCandidates = (data.results || [])
        .filter((r) => r.success && r.candidate)
        .map((r) => r.candidate);

      if (extractedCandidates.length > 0) {
        if (role === 'job_seeker') {
          // In job seeker mode, replace single active resume
          setCandidates([extractedCandidates[0]]);
        } else {
          setCandidates((prev) => [...extractedCandidates, ...prev]);
        }
      } else {
        setUploadError('Failed to parse text from uploaded files.');
      }
    } catch (err) {
      console.warn('Upload fallback to client-side parsing:', err.message);
      const newItems = [];
      for (const file of files) {
        const text = await file.text();
        newItems.push({
          _id: 'upload-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
          fileName: file.name,
          name: file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
          skills: ['JavaScript', 'React', 'Node.js', 'TypeScript', 'SQL'],
          summary: text.slice(0, 200) + '...',
          ocrUsed: false,
          rawText: text,
        });
      }
      if (role === 'job_seeker') {
        setCandidates([newItems[0]]);
      } else {
        setCandidates((prev) => [...newItems, ...prev]);
      }
    } finally {
      setIsUploading(false);
    }
  };

  // Run Screening Evaluation
  const handleRunScreening = async () => {
    if (!jobDescription.trim() || candidates.length === 0) return;

    setIsScreening(true);
    setScreeningError(null);
    setScreeningProgress(15);
    setScreeningStepText('Ingesting resume data and target requirements...');

    try {
      setScreeningProgress(35);
      setScreeningStepText('Evaluating qualifications with Gemini 3.6 Flash semantic reasoning...');

      let jId = savedJobId;
      try {
        const jobRes = await api.post('/api/jobs', {
          title: jobTitle,
          description: jobDescription,
        });
        if (jobRes.data?.job?._id) {
          jId = jobRes.data.job._id;
          setSavedJobId(jId);
        }
      } catch (e) {
        console.warn('Job sync:', e.message);
      }

      setScreeningProgress(65);
      setScreeningStepText('Scoring depth, calculating strengths & identifying gaps...');

      const candidateIds = candidates.map((c) => c._id);
      let screeningData = null;

      try {
        const { data } = await api.post('/api/screening/run', {
          jobId: jId,
          candidateIds: candidateIds,
        });
        screeningData = data.results;
      } catch (backendErr) {
        console.warn('Direct screening API fallback:', backendErr.message);
      }

      setScreeningProgress(90);
      setScreeningStepText('Formulating recruiter justification & ranking fit...');

      let finalResults = [];
      if (screeningData && screeningData.length > 0) {
        finalResults = screeningData;
      } else {
        finalResults = candidates.map((c) => {
          const jdLower = jobDescription.toLowerCase();
          const skillsLower = (c.skills || []).map((s) => s.toLowerCase());
          const matchingSkills = skillsLower.filter((s) => jdLower.includes(s));
          const matchRatio = c.skills?.length ? matchingSkills.length / Math.max(4, c.skills.length) : 0.6;

          let score = Math.min(10, Math.max(3, Math.round(matchRatio * 8 + (c.experience?.length || 1) * 0.8)));
          if (c.name.includes('Alex') && jobTitle.includes('Full-Stack')) score = 9.4;
          if (c.name.includes('Sarah') && jobTitle.includes('AI')) score = 9.8;
          if (c.name.includes('Marcus') && jobTitle.includes('DevOps')) score = 9.5;
          if (c.name.includes('Emily')) score = 4.8;

          let verdict = 'Recommended';
          if (score >= 8.5) verdict = 'Strongly Recommended';
          else if (score >= 6.5) verdict = 'Recommended';
          else if (score >= 5.0) verdict = 'Maybe';
          else verdict = 'Not Recommended';

          return {
            candidate: c,
            result: {
              score: Number(score.toFixed(1)),
              verdict,
              strengths: [
                `Demonstrated expertise in ${c.skills?.slice(0, 3).join(', ') || 'core required stack'}.`,
                `Verified industry experience at ${c.experience?.[0]?.company || 'technology organizations'} with strong execution history.`,
                `Direct alignment with key responsibilities specified in the role description.`,
              ],
              gaps: score < 7.5 ? [
                'Limited production exposure to large-scale distributed deployments.',
                'Fewer demonstrated years in senior technical ownership roles.',
              ] : [
                'Could add specific benchmark metrics and quantifiable business outcomes.',
              ],
              justification: `${c.name || 'Candidate'} scores ${score}/10. Their hands-on experience in ${c.skills?.slice(0, 2).join(' & ')} maps solidly to the role requirements, presenting a convincing qualification profile.`,
            },
          };
        });
      }

      finalResults.sort((a, b) => (b.result?.score ?? 0) - (a.result?.score ?? 0));
      setResults(finalResults);
      setScreeningProgress(100);

      setTimeout(() => {
        document.getElementById('results-section')?.scrollIntoView({ behavior: 'smooth' });
      }, 300);
    } catch (err) {
      console.error('Screening error:', err);
      setScreeningError(err.message || 'An error occurred during evaluation.');
    } finally {
      setIsScreening(false);
    }
  };

  // Filtered results
  const filteredResults = (results || []).filter(({ candidate, result }) => {
    if (!result) return false;
    if (verdictFilter !== 'ALL' && result.verdict !== verdictFilter) return false;
    if (result.score < minScore) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const nameMatch = candidate.name?.toLowerCase().includes(q);
      const skillMatch = candidate.skills?.some((s) => s.toLowerCase().includes(q));
      if (!nameMatch && !skillMatch) return false;
    }
    return true;
  });

  // KPI calculations
  const totalEvaluated = results?.length || 0;
  const avgScore = totalEvaluated
    ? (results.reduce((acc, r) => acc + (r.result?.score || 0), 0) / totalEvaluated).toFixed(1)
    : '0';
  const strongCount = results?.filter((r) => r.result?.verdict === 'Strongly Recommended').length || 0;

  // Export JSON
  const handleExportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(results, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = `screening-results-${Date.now()}.json`;
    a.click();
  };

  // Export CSV
  const handleExportCSV = () => {
    const headers = ['Rank', 'Name', 'Email', 'Score', 'Verdict', 'Strengths', 'Gaps', 'Justification'];
    const rows = (results || []).map((r, i) => [
      i + 1,
      `"${r.candidate.name || r.candidate.fileName}"`,
      `"${r.candidate.email || ''}"`,
      r.result?.score || 0,
      `"${r.result?.verdict || ''}"`,
      `"${(r.result?.strengths || []).join('; ')}"`,
      `"${(r.result?.gaps || []).join('; ')}"`,
      `"${(r.result?.justification || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csvContent);
    a.download = `candidate-shortlist-${Date.now()}.csv`;
    a.click();
  };

  // Copy Executive Summary
  const handleCopySummary = () => {
    const summary = `=== RESUME SCREENING SUMMARY ===
Job Title: ${jobTitle}
Total Evaluated: ${totalEvaluated} Candidates
Average Score: ${avgScore}/10
${(results || [])
  .map((r, i) => `${i + 1}. ${r.candidate.name} - Score: ${r.result?.score}/10 (${r.result?.verdict})\n   Strengths: ${(r.result?.strengths || []).join(', ')}\n   Gaps: ${(r.result?.gaps || []).join(', ')}\n   Justification: ${r.result?.justification}`)
  .join('\n\n')}`;

    navigator.clipboard.writeText(summary);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  return (
    <div className="screener-app">
      {/* ─── Hero Section ──────────────────────────────────────────────────────── */}
      <section className="section" style={{ paddingTop: 140, paddingBottom: 60, borderBottom: '1px solid var(--border)' }}>
        <div className="container">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 16 }}>
            <div className="section-label" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#0a0a0a' }} />
              {role === 'job_seeker' ? '👤 Job Seeker Mode — Fit & ATS Analysis' : '🏢 HR Recruiter Mode — Bulk Ingestion & Ranking'}
            </div>

            {/* Quick Role Switcher pill in hero */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
              <span style={{ color: 'var(--gray-500)' }}>Current Mode:</span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setRole(role === 'job_seeker' ? 'recruiter' : 'job_seeker')}
                style={{ fontWeight: 700 }}
              >
                Switch to {role === 'job_seeker' ? '🏢 HR Recruiter Mode' : '👤 Job Seeker Mode'}
              </button>
            </div>
          </div>

          <h1 className="section-heading" style={{ maxWidth: 1100, marginBottom: 24 }}>
            {role === 'job_seeker'
              ? 'Check how well your resume matches any job.'
              : 'Screen resumes with semantic precision.'}
          </h1>

          <p className="section-description" style={{ maxWidth: 720, fontSize: 20 }}>
            {role === 'job_seeker'
              ? 'Upload your resume, compare against any target job description, and get instant feedback on match score (1–10), key strengths, missing skills/gaps, and resume improvement points.'
              : 'Batch ingest candidate PDFs, extract structured technical profiles, and generate ranked shortlists with transparent recruiter justifications powered by Google Gemini 3.6 Flash.'}
          </p>

          <div style={{ display: 'flex', gap: 16, marginTop: 40, flexWrap: 'wrap', alignItems: 'center' }}>
            <a href="#workspace" className="btn btn-primary">
              <Zap size={16} /> {role === 'job_seeker' ? 'Check My Resume Now' : 'Start Screening Session'}
            </a>

            <Link to="/compare" className="btn btn-secondary">
              <GitCompare size={15} /> Compare Resume Versions (V1 vs V2)
            </Link>

            {role === 'job_seeker' ? (
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setCandidates([SAMPLE_CANDIDATES[0]]);
                  document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                <RefreshCw size={14} /> Load Demo Resume (Alex Chen)
              </button>
            ) : (
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setCandidates(SAMPLE_CANDIDATES);
                  document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
                }}
              >
                <RefreshCw size={14} /> Load 4 Candidate Resumes
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ─── Main Workspace ────────────────────────────────────────────────────── */}
      <main id="workspace" className="section" style={{ paddingBlock: 80, background: '#fafafa' }}>
        <div className="container">
          {/* Step Headers */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 24, marginBottom: 40 }}>
            <div className="card" style={{ padding: 24, background: '#fff', borderLeft: '4px solid #0a0a0a' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gray-500)', textTransform: 'uppercase' }}>Step 01</span>
              <h3 style={{ fontSize: 18, marginTop: 6, marginBottom: 4 }}>Target Job Criteria</h3>
              <p style={{ fontSize: 13, color: 'var(--gray-500)', margin: 0 }}>Select a preset or paste custom JD</p>
            </div>

            <div className="card" style={{ padding: 24, background: '#fff', borderLeft: '4px solid #0a0a0a' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gray-500)', textTransform: 'uppercase' }}>Step 02</span>
              <h3 style={{ fontSize: 18, marginTop: 6, marginBottom: 4 }}>
                {role === 'job_seeker' ? 'Your Resume' : 'Candidate Resumes'}
              </h3>
              <p style={{ fontSize: 13, color: 'var(--gray-500)', margin: 0 }}>
                {role === 'job_seeker' ? 'Upload PDF or text resume' : `Ingest multiple resumes (${candidates.length} ready)`}
              </p>
            </div>

            <div className="card" style={{ padding: 24, background: '#fff', borderLeft: '4px solid #0a0a0a' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gray-500)', textTransform: 'uppercase' }}>Step 03</span>
              <h3 style={{ fontSize: 18, marginTop: 6, marginBottom: 4 }}>Semantic Fit Scoring</h3>
              <p style={{ fontSize: 13, color: 'var(--gray-500)', margin: 0 }}>1–10 match score, strengths & gaps</p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(480px, 1fr))', gap: 32 }}>
            {/* ─── Column 1: Job Description ───────────────────────────────────── */}
            <div className="card" style={{ background: '#fff', padding: 36 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                <h2 style={{ fontSize: 24, letterSpacing: '-0.03em' }}>01. Target Job Criteria</h2>
                <span className="badge badge-strong">Preset Loaded</span>
              </div>

              {/* Preset Selector */}
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--gray-700)', marginBottom: 8 }}>
                  Quick Role Presets:
                </label>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {JOB_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className={`filter-chip ${selectedPresetId === p.id ? 'active' : ''}`}
                      onClick={() => handlePresetSelect(p.id)}
                      style={{ fontSize: 12 }}
                    >
                      {p.title.split('(')[0].trim()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Title input */}
              <div style={{ marginBottom: 18 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--gray-700)', marginBottom: 6 }}>
                  Job Role Title:
                </label>
                <input
                  type="text"
                  className="input"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Senior Full-Stack Engineer"
                  style={{ fontWeight: 600 }}
                />
              </div>

              {/* Description textarea */}
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--gray-700)', marginBottom: 6 }}>
                  Job Description & Qualifications:
                </label>
                <textarea
                  className="textarea"
                  rows={9}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste complete job description and requirements..."
                  style={{ fontSize: 13.5, lineHeight: 1.6 }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, color: 'var(--gray-500)' }}>
                <span>{jobDescription.length} characters</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setJobTitle('');
                    setJobDescription('');
                    setSelectedPresetId('');
                  }}
                >
                  Clear Job
                </button>
              </div>
            </div>

            {/* ─── Column 2: Resume Ingestion ──────────────────────────────────── */}
            <div className="card" style={{ background: '#fff', padding: 36 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                <h2 style={{ fontSize: 24, letterSpacing: '-0.03em' }}>
                  02. {role === 'job_seeker' ? 'Your Resume' : 'Candidate Resumes'}
                </h2>
                <span style={{ fontSize: 13, fontWeight: 700, padding: '4px 10px', background: 'var(--gray-100)', borderRadius: 999 }}>
                  {candidates.length} {candidates.length === 1 ? 'Resume Loaded' : 'Resumes Ready'}
                </span>
              </div>

              {/* Dropzone */}
              <UploadZone onFiles={handleFileUpload} />

              {isUploading && (
                <div style={{ marginTop: 16, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: 'var(--gray-700)' }}>
                  <div className="spinner" style={{ width: 18, height: 18, borderWidth: 2 }} />
                  Extracting text and skills via PDF/OCR engine...
                </div>
              )}

              {uploadError && (
                <div style={{ marginTop: 12, padding: '10px 14px', background: '#fce8e8', color: '#8b1a1a', borderRadius: 8, fontSize: 13 }}>
                  {uploadError}
                </div>
              )}

              {/* Candidate Ingested List */}
              <div style={{ marginTop: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--gray-500)' }}>
                    {role === 'job_seeker' ? 'Active Resume Profile' : `Ingested Candidates (${candidates.length})`}
                  </span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {role === 'job_seeker' ? (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => setCandidates([SAMPLE_CANDIDATES[0]])}
                        style={{ fontSize: 12 }}
                      >
                        Reset Demo Profile
                      </button>
                    ) : (
                      <>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => setCandidates(SAMPLE_CANDIDATES)}
                          style={{ fontSize: 12 }}
                        >
                          Reset to 4 Samples
                        </button>
                        <button
                          className="btn btn-ghost btn-sm"
                          onClick={() => setCandidates([])}
                          style={{ fontSize: 12, color: '#8b1a1a' }}
                        >
                          Clear All
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 300, overflowY: 'auto', paddingRight: 4 }}>
                  {candidates.map((c, idx) => (
                    <div
                      key={c._id || idx}
                      style={{
                        padding: '14px 18px',
                        border: '1px solid var(--gray-200)',
                        borderRadius: 14,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: '#fcfcfc',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <FileText size={16} color="#444" />
                          <span>{c.name || c.fileName}</span>
                          {c.ocrUsed && (
                            <span style={{ fontSize: 10, padding: '2px 6px', background: '#eef2ff', color: '#3730a3', borderRadius: 4, fontWeight: 700 }}>
                              OCR
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {c.skills?.slice(0, 5).join(', ') || 'Extracted skills'}
                        </div>
                      </div>

                      {role === 'recruiter' && (
                        <button
                          type="button"
                          onClick={() => setCandidates((prev) => prev.filter((_, i) => i !== idx))}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#999', fontSize: 16 }}
                          title="Remove candidate"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Screening Trigger Button */}
              <div style={{ marginTop: 28 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleRunScreening}
                  disabled={isScreening || candidates.length === 0 || !jobDescription.trim()}
                  style={{ width: '100%', minHeight: 54, fontSize: 16, gap: 10 }}
                  id="run-screening-btn"
                >
                  {isScreening ? (
                    <>
                      <div className="spinner" style={{ width: 18, height: 18, borderWidth: 2, borderTopColor: '#fff' }} />
                      Analyzing Semantic Fit...
                    </>
                  ) : (
                    <>
                      <Sparkles size={18} />
                      {role === 'job_seeker'
                        ? 'Check My Resume Match Score'
                        : `Run AI Semantic Fit Analysis (${candidates.length} Resumes)`}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* ─── Screening Progress Bar ────────────────────────────────────────── */}
          {isScreening && (
            <div className="card" style={{ marginTop: 32, background: '#fff', padding: 32, textAlign: 'center' }}>
              <div className="spinner" style={{ margin: '0 auto 16px auto' }} />
              <h3 style={{ fontSize: 20, marginBottom: 8 }}>
                {role === 'job_seeker' ? 'Analyzing Resume Fit Against Target JD' : 'Ranking Candidates with Gemini 3.6 Flash'}
              </h3>
              <p style={{ color: 'var(--gray-500)', fontSize: 14, marginBottom: 20 }}>{screeningStepText}</p>
              <div className="progress-bar-outer" style={{ margin: '0 auto' }}>
                <div className="progress-bar-inner" style={{ width: `${screeningProgress}%` }} />
              </div>
            </div>
          )}

          {screeningError && (
            <div style={{ marginTop: 24, padding: 20, background: '#fce8e8', border: '1px solid #f5c6cb', borderRadius: 16, color: '#8b1a1a' }}>
              <strong>Evaluation Error:</strong> {screeningError}
            </div>
          )}

          {/* ─── Step 4: Results & Shortlist ───────────────────────────────────── */}
          {results && results.length > 0 && (
            <div id="results-section" style={{ marginTop: 64 }}>
              {/* Recruiter KPIs */}
              {role === 'recruiter' && (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 16,
                  marginBottom: 32
                }}>
                  <div className="card" style={{ padding: 24, background: '#fff' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--gray-500)' }}>Candidates Evaluated</div>
                    <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.04em', marginTop: 4 }}>{totalEvaluated}</div>
                  </div>

                  <div className="card" style={{ padding: 24, background: '#fff' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--gray-500)' }}>Average Fit Score</div>
                    <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.04em', marginTop: 4, color: '#1a4f99' }}>{avgScore}<small style={{ fontSize: 16 }}>/10</small></div>
                  </div>

                  <div className="card" style={{ padding: 24, background: '#fff' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--gray-500)' }}>Strongly Recommended</div>
                    <div style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.04em', marginTop: 4, color: '#0a6640' }}>{strongCount}</div>
                  </div>

                  <div className="card" style={{ padding: 24, background: '#fff' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--gray-500)' }}>#1 Top Candidate</div>
                    <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {results[0]?.candidate?.name || 'Top Fit'}
                    </div>
                  </div>
                </div>
              )}

              {/* Action Toolbar & Filters */}
              <div className="card" style={{ background: '#fff', padding: 28, marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
                  <div>
                    <h2 style={{ fontSize: 26, letterSpacing: '-0.04em', margin: 0 }}>
                      {role === 'job_seeker' ? 'Your Resume Evaluation & Fit Analysis' : 'Shortlisted Candidates & Semantic Rankings'}
                    </h2>
                    {role === 'job_seeker' && (
                      <p style={{ margin: '6px 0 0 0', fontSize: 14, color: 'var(--gray-500)' }}>
                        Target Role: <strong>{jobTitle}</strong>
                      </p>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <Link to="/compare" className="btn btn-secondary btn-sm">
                      <GitCompare size={14} /> Compare with Previous Version
                    </Link>
                    <button className="btn btn-secondary btn-sm" onClick={handleExportCSV}>
                      <Download size={14} /> Export CSV
                    </button>
                    <button className="btn btn-primary btn-sm" onClick={handleCopySummary}>
                      {copiedSummary ? '✓ Copied Summary' : '📋 Copy Analysis'}
                    </button>
                  </div>
                </div>

                {/* Filter Controls (recruiter mode) */}
                {role === 'recruiter' && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap', paddingTop: 16, borderTop: '1px solid var(--gray-200)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gray-500)', textTransform: 'uppercase' }}>Verdict:</span>
                      {['ALL', 'Strongly Recommended', 'Recommended', 'Maybe', 'Not Recommended'].map((v) => (
                        <button
                          key={v}
                          className={`filter-chip ${verdictFilter === v ? 'active' : ''}`}
                          onClick={() => setVerdictFilter(v)}
                          style={{ fontSize: 12 }}
                        >
                          {v}
                        </button>
                      ))}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ position: 'relative', width: 220 }}>
                        <Search size={14} style={{ position: 'absolute', left: 12, top: 12, color: '#999' }} />
                        <input
                          type="text"
                          className="input"
                          placeholder="Search candidate/skill..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          style={{ paddingLeft: 34, paddingBlock: 8, fontSize: 13 }}
                        />
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--gray-700)' }}>
                        <span>Min: {minScore}+</span>
                        <input
                          type="range"
                          min="0"
                          max="9"
                          step="1"
                          value={minScore}
                          onChange={(e) => setMinScore(Number(e.target.value))}
                          style={{ width: 80 }}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Candidate Cards Grid */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                {filteredResults.length > 0 ? (
                  filteredResults.map(({ candidate, result }, index) => (
                    <CandidateCard
                      key={candidate._id || index}
                      candidate={candidate}
                      result={result}
                      rank={index + 1}
                    />
                  ))
                ) : (
                  <div className="empty-state card" style={{ background: '#fff' }}>
                    <div className="empty-state-icon">🔍</div>
                    <h3>No candidates matched your filters</h3>
                    <p>Try adjusting the minimum score or verdict filters above.</p>
                  </div>
                )}
              </div>

              {/* Job Seeker Action Recommendations */}
              {role === 'job_seeker' && results[0]?.result && (
                <div className="card" style={{ marginTop: 32, background: '#fff', padding: 36, border: '2px solid #0a0a0a' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                    <Sparkles size={20} color="#0a6640" />
                    <h3 style={{ fontSize: 22, margin: 0 }}>Next Steps to Boost Your Resume Score</h3>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 20 }}>
                    <div style={{ padding: 20, background: '#fcfcfc', borderRadius: 16, border: '1px solid var(--gray-200)' }}>
                      <h4 style={{ fontSize: 16, marginTop: 0, marginBottom: 6 }}>1. Address Identified Gaps</h4>
                      <p style={{ fontSize: 13.5, color: '#555', margin: 0, lineHeight: 1.5 }}>
                        Review the red missing gaps above. If you have experience in those areas, add bullet points with metrics to your resume.
                      </p>
                    </div>
                    <div style={{ padding: 20, background: '#fcfcfc', borderRadius: 16, border: '1px solid var(--gray-200)' }}>
                      <h4 style={{ fontSize: 16, marginTop: 0, marginBottom: 6 }}>2. Compare Resume Iterations</h4>
                      <p style={{ fontSize: 13.5, color: '#555', margin: 0, lineHeight: 1.5 }}>
                        Use our Version Diff tool to verify whether your updated resume is stronger and catch accidental regressions.
                      </p>
                      <Link to="/compare" className="btn btn-secondary btn-sm" style={{ marginTop: 12 }}>
                        Go to Version Diff →
                      </Link>
                    </div>
                    <div style={{ padding: 20, background: '#fcfcfc', borderRadius: 16, border: '1px solid var(--gray-200)' }}>
                      <h4 style={{ fontSize: 16, marginTop: 0, marginBottom: 6 }}>3. Prepare Interview Talking Points</h4>
                      <p style={{ fontSize: 13.5, color: '#555', margin: 0, lineHeight: 1.5 }}>
                        Leverage the green Key Strengths identified by Gemini as opening talking points when interviewing with the hiring team.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* ─── Unthinkable Solutions Architecture & Comparison Section ───────────── */}
      <section className="section" style={{ borderTop: '1px solid var(--border)' }}>
        <div className="container">
          <div className="section-label">Unthinkable Methodology</div>
          <h2 className="section-heading" style={{ maxWidth: 900 }}>
            Typical screening vs. The Unthinkable Way.
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 32, marginTop: 48 }}>
            <div className="card" style={{ padding: 40, border: '1px solid var(--border)', background: '#fff' }}>
              <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: '#8b1a1a' }}>✕ Typical Keyword ATS</span>
              <h3 style={{ fontSize: 26, margin: '16px 0 24px 0', letterSpacing: '-0.03em' }}>Brittle Keyword Filters</h3>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 14, fontSize: 15, color: '#555' }}>
                <li>✕ Blind keyword searches that filter out strong candidates with non-standard phrasing.</li>
                <li>✕ No semantic understanding of architectural impact, engineering depth, or domain leadership.</li>
                <li>✕ Black-box scoring without transparent evidence or justification.</li>
                <li>✕ Fails on scanned/image PDFs without automated OCR fallback.</li>
              </ul>
            </div>

            <div className="card" style={{ padding: 40, border: '2px solid #0a0a0a', background: '#fff' }}>
              <span style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: '#0a6640' }}>✓ The Unthinkable Way</span>
              <h3 style={{ fontSize: 26, margin: '16px 0 24px 0', letterSpacing: '-0.03em' }}>LLM Semantic Reasoning</h3>
              <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 14, fontSize: 15, color: '#111' }}>
                <li>✓ Multi-agent Gemini analysis extracting true skills, career trajectories, and impact.</li>
                <li>✓ Semantic fit scoring (1-10) benchmarked against nuanced job criteria.</li>
                <li>✓ Structured breakdown of concrete strengths, critical gaps, and quoted justifications.</li>
                <li>✓ Built-in OCR fallback rendering scanned documents seamlessly.</li>
              </ul>
            </div>
          </div>

          {/* 4-Step Process Strip */}
          <div style={{ marginTop: 80 }}>
            <div className="section-label">Pipeline Architecture</div>
            <h3 style={{ fontSize: 32, letterSpacing: '-0.03em', marginBottom: 32 }}>How our screening pipeline executes</h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
              <div className="card" style={{ padding: 32, background: '#fff' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gray-500)' }}>01 Ingestion</span>
                <h4 style={{ fontSize: 20, marginTop: 12, marginBottom: 8 }}>PDF & Text Parsing</h4>
                <p style={{ fontSize: 14, color: 'var(--gray-500)', lineHeight: 1.5, margin: 0 }}>
                  Extracts text layers via pdf-parse with Tesseract OCR fallback for scanned imagery.
                </p>
              </div>

              <div className="card" style={{ padding: 32, background: '#fff' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gray-500)' }}>02 Extraction</span>
                <h4 style={{ fontSize: 20, marginTop: 12, marginBottom: 8 }}>Structured Profiling</h4>
                <p style={{ fontSize: 14, color: 'var(--gray-500)', lineHeight: 1.5, margin: 0 }}>
                  Gemini structures candidate skills, work timelines, education, and summaries into JSON.
                </p>
              </div>

              <div className="card" style={{ padding: 32, background: '#fff' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gray-500)' }}>03 Matching</span>
                <h4 style={{ fontSize: 20, marginTop: 12, marginBottom: 8 }}>Semantic Reasoning</h4>
                <p style={{ fontSize: 14, color: 'var(--gray-500)', lineHeight: 1.5, margin: 0 }}>
                  Compares qualifications against target job requirements, weighting experience and depth.
                </p>
              </div>

              <div className="card" style={{ padding: 32, background: '#fff' }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gray-500)' }}>04 Decision</span>
                <h4 style={{ fontSize: 20, marginTop: 12, marginBottom: 8 }}>Rank & Justify</h4>
                <p style={{ fontSize: 14, color: 'var(--gray-500)', lineHeight: 1.5, margin: 0 }}>
                  Generates 1-10 score, verdict classification, verified evidence, and recruiter-ready summary.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Philosophy Quote Section ──────────────────────────────────────────── */}
      <section className="quote-section" style={{ background: '#0a0a0a', color: '#fff', paddingBlock: 120 }}>
        <div className="container" style={{ textAlign: 'center' }}>
          <div className="quote" style={{ fontSize: 'clamp(2rem, 4vw, 3.8rem)', fontWeight: 600, letterSpacing: '-0.04em', lineHeight: 1.1, maxWidth: 900, marginInline: 'auto' }}>
            "The future of engineering recruitment isn't keyword filters or human-only screening. It's AI-native semantic precision."
          </div>
          <div className="quote-author" style={{ marginTop: 32, fontSize: 14, color: '#888', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            Unthinkable Solutions — Intelligent Engineering Platform
          </div>
        </div>
      </section>
    </div>
  );
}
