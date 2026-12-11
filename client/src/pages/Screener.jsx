import { competitionRanks, rankKey } from '../utils/ranking';
import { useState } from 'react';
import { Layers, FileText, ArrowRight, Download, Search, RefreshCw, Building2, ShieldCheck, AlertTriangle, Trash2, Mail, Check, Lock, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import UploadZone from '../components/UploadZone';
import CandidateCard from '../components/CandidateCard';
import MailModal from '../components/MailModal';
import Tour, { startTour } from '../components/Tour';
import { JOB_PRESETS, SAMPLE_CANDIDATES } from '../data/presets';
import { useAuth } from '../context/AuthContext';
import { useScreening, isStoredId } from '../context/ScreeningContext';

export default function Screener() {
  const { setIsRoleModalOpen, isVerified, openSignIn } = useAuth();
  const {
    selectedPresetId,
    jobTitle,
    setJobTitle,
    jobDescription,
    setJobDescription,
    handlePresetSelect,
    candidates,
    setCandidates,
    isUploading,
    uploadError,
    handleFileUpload,
    isScreening,
    screeningProgress,
    screeningStepText,
    results,
    screeningError,
    handleRunScreening,
    blindMode,
    setBlindMode,
    verdictFilter,
    setVerdictFilter,
    minScore,
    setMinScore,
    searchQuery,
    setSearchQuery,
    duplicateMap,
    clearDatabase: contextClearDatabase,
    selectedIds,
    setSelectedIds,
    toggleSelected,
    mailStatus,
  } = useScreening();

  const [showMailModal, setShowMailModal] = useState(false);

  // Demo mode: everything works without an account except sending email, which needs a verified
  // address. Sign-in opens on demand and the mail window follows straight after.
  const handleMailClick = () => {
    if (isVerified) {
      setShowMailModal(true);
      return;
    }
    openSignIn(
      'Sending emails to candidates needs a verified email address. Sign in with a one-time code and the mail window will open right after.',
      () => setShowMailModal(true)
    );
  };

  const [copiedSummary, setCopiedSummary] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const handleClearDatabase = async () => {
    setIsClearing(true);
    try {
      await contextClearDatabase();
    } catch (e) {
      console.error('Failed to clear database:', e);
    } finally {
      setIsClearing(false);
      setShowClearConfirm(false);
    }
  };

  // Filtered results
  // Ranks come from the full list so filters don't renumber them, and ties share a rank
  const ranks = competitionRanks(results || []);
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

  // Selection for mailing: "select all" acts on the candidates currently visible after filters
  const visibleStoredIds = filteredResults.map(({ candidate }) => String(candidate._id)).filter(isStoredId);
  const allVisibleSelected = visibleStoredIds.length > 0 && visibleStoredIds.every((id) => selectedIds.has(id));
  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visibleStoredIds.forEach((id) => next.delete(id));
      else visibleStoredIds.forEach((id) => next.add(id));
      return next;
    });
  };
  const selectByVerdict = (verdicts) => {
    setSelectedIds(new Set(
      (results || [])
        .filter((r) => verdicts.includes(r.result?.verdict))
        .map((r) => String(r.candidate._id))
        .filter(isStoredId)
    ));
  };

  // KPI calculations
  const totalEvaluated = results?.length || 0;
  const avgScore = totalEvaluated
    ? (results.reduce((acc, r) => acc + (r.result?.score || 0), 0) / totalEvaluated).toFixed(1)
    : '0';
  const strongCount = results?.filter((r) => r.result?.verdict === 'Strongly Recommended').length || 0;

  // File download helper — uses data URI to guarantee filename across all browsers
  // Blob URLs produce UUID filenames in Chromium/Edge; data URIs honor the download attribute.
  const triggerDownload = (content, filename, mimeType) => {
    const link = document.createElement('a');
    // Use data URI — this guarantees the download attribute filename is used
    link.href = `data:${mimeType};charset=utf-8,` + encodeURIComponent(content);
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    // Clean up immediately — data URIs don't need revocation
    requestAnimationFrame(() => {
      if (document.body.contains(link)) document.body.removeChild(link);
    });
  };

  // Export JSON
  const handleExportJSON = () => {
    const exportData = (filteredResults && filteredResults.length > 0) ? filteredResults : (results || []);
    if (!exportData || exportData.length === 0) return;
    const jsonStr = JSON.stringify(exportData, null, 2);
    triggerDownload(jsonStr, 'candidate_shortlist.json', 'application/json');
  };

  // Export CSV — generates CSV entirely client-side to avoid blob URL filename issues
  const [exportedCSV, setExportedCSV] = useState(false);
  const handleExportCSV = () => {
    const exportData = (filteredResults && filteredResults.length > 0) ? filteredResults : (results || []);
    if (!exportData || exportData.length === 0) return;

    const clean = (val) => `"${String(val ?? '').replace(/"/g, '""').replace(/\r?\n|\r/g, ' ')}"`;

    const headers = [
      'Rank',
      'Candidate Name',
      'Email',
      'File Name',
      'Fit Score',
      'Verdict',
      'Key Strengths',
      'Identified Gaps',
      'Recruiter Justification',
      'Extracted Skills',
    ];

    const rows = exportData.map(({ candidate, result }) => [
      (() => { const r = ranks.get(rankKey({ candidate })); return r ? `${r.rank}${r.tied ? '=' : ''}` : ''; })(),
      clean(candidate?.name || candidate?.fileName),
      clean(candidate?.email || 'N/A'),
      clean(candidate?.fileName || ''),
      result?.score ?? 0,
      clean(result?.verdict || ''),
      clean((result?.strengths || []).join('; ')),
      clean((result?.gaps || []).join('; ')),
      clean(result?.justification || ''),
      clean((candidate?.skills || []).join('; ')),
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    triggerDownload(csvContent, 'candidate_shortlist.csv', 'text/csv');

    setExportedCSV(true);
    setTimeout(() => {
      setExportedCSV(false);
    }, 2000);
  };

  // Copy Executive Summary
  const handleCopySummary = () => {
    const summary = `=== HR RESUME SCREENING SHORTLIST REPORT ===
Target Role: ${jobTitle}
Candidates Evaluated: ${totalEvaluated}
Average Fit Score: ${avgScore}/10
Strongly Recommended: ${strongCount}

${(results || [])
  .map((r, i) => `Rank #${i + 1}: ${r.candidate.name} — Fit Score: ${r.result?.score}/10 [${r.result?.verdict}]\n• Strengths: ${(r.result?.strengths || []).join(', ')}\n• Gaps: ${(r.result?.gaps || []).join(', ')}\n• Recruiter Justification: ${r.result?.justification}`)
  .join('\n\n')}`;

    navigator.clipboard.writeText(summary);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  return (
    <div className="screener-app">
      <Tour />
      {/* ─── Hero Section ──────────────────────────────────────────────────────── */}
      <section className="section" style={{ paddingTop: 140, paddingBottom: 60, borderBottom: '1px solid var(--border)' }}>
        <div className="container">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 16, marginBottom: 16 }}>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
              <button
                className="btn btn-ghost btn-sm"
                onClick={startTour}
                style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}
                title="Replay the quick walkthrough"
              >
                <Compass size={14} /> How it works
              </button>

              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setShowClearConfirm(true)}
                style={{
                  color: '#ef4444',
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
                title="Delete the candidates, saved jobs, and screening results stored for your session"
              >
                <Trash2 size={14} /> Clear My Data
              </button>

              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setIsRoleModalOpen(true)}
                style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <ShieldCheck size={14} color="#0a6640" /> Recruiter Settings
              </button>
            </div>
          </div>

          <h1 className="section-heading" style={{ maxWidth: 1100, marginBottom: 24 }}>
            Screen candidate resumes with semantic precision.
          </h1>

          <p className="section-description" style={{ maxWidth: 740, fontSize: 20 }}>
            Batch ingest candidate PDFs, extract structured technical profiles with automated OCR, and generate ranked shortlists with transparent justifications, then email candidates and run OSINT background checks.
          </p>

          <div style={{ display: 'flex', gap: 16, marginTop: 40, flexWrap: 'wrap', alignItems: 'center' }}>
            <a href="#workspace" className="btn btn-primary">
              <ArrowRight size={16} /> Start Screening Session
            </a>

            <button
              className="btn btn-secondary"
              onClick={() => {
                setCandidates(SAMPLE_CANDIDATES);
                document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              <RefreshCw size={14} /> Load Sample Resumes
            </button>

            <Link to="/history" className="btn btn-ghost">
              <Building2 size={15} /> Candidate Database
            </Link>
          </div>

          {/* ─── Clear DB Confirmation Modal ─────────────────────────────────────── */}
          {showClearConfirm && (
            <div
              style={{
                position: 'fixed',
                top: 0, left: 0, right: 0, bottom: 0,
                background: 'rgba(0, 0, 0, 0.6)',
                backdropFilter: 'blur(4px)',
                zIndex: 9999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 20
              }}
              onClick={() => setShowClearConfirm(false)}
            >
              <div
                style={{
                  background: 'var(--card-bg)',
                  border: '1px solid var(--border)',
                  borderRadius: 20,
                  padding: 32,
                  maxWidth: 460,
                  width: '100%',
                  boxShadow: '0 20px 40px rgba(0,0,0,0.3)',
                  textAlign: 'center'
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  style={{
                    width: 56, height: 56, borderRadius: '50%',
                    background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    margin: '0 auto 16px auto'
                  }}
                >
                  <AlertTriangle size={28} />
                </div>
                <h3 style={{ fontSize: 20, fontWeight: 700, margin: '0 0 10px 0', color: 'var(--black)' }}>
                  Clear Your Data?
                </h3>
                <p style={{ fontSize: 14, color: 'var(--gray-500)', lineHeight: 1.5, margin: '0 0 24px 0' }}>
                  This will permanently delete the candidate profiles, screening results, and saved jobs stored for your session. This action cannot be undone.
                </p>
                <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowClearConfirm(false)}
                    disabled={isClearing}
                    style={{ flex: 1 }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={handleClearDatabase}
                    disabled={isClearing}
                    style={{
                      flex: 1,
                      background: '#ef4444',
                      color: '#fff',
                      fontWeight: 700,
                      border: 'none'
                    }}
                  >
                    {isClearing ? 'Clearing...' : 'Yes, Clear All'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ─── Main Workspace ────────────────────────────────────────────────────── */}
      <main id="workspace" className="section" style={{ paddingBlock: 60, background: '#fafafa' }}>
        <div className="container">
          {/* Step Headers */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20, marginBottom: 36 }}>
            <div className="card" style={{ padding: 24, background: '#fff' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gray-500)', textTransform: 'uppercase' }}>Step 01</span>
              <h3 style={{ fontSize: 18, marginTop: 6, marginBottom: 4 }}>Target Job Criteria</h3>
              <p style={{ fontSize: 13, color: 'var(--gray-500)', margin: 0 }}>Select a preset or paste custom JD</p>
            </div>

            <div className="card" style={{ padding: 24, background: '#fff' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gray-500)', textTransform: 'uppercase' }}>Step 02</span>
              <h3 style={{ fontSize: 18, marginTop: 6, marginBottom: 4 }}>Candidate Batch Resumes</h3>
              <p style={{ fontSize: 13, color: 'var(--gray-500)', margin: 0 }}>Ingest multiple resumes ({candidates.length} ready)</p>
            </div>

            <div className="card" style={{ padding: 24, background: '#fff' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gray-500)', textTransform: 'uppercase' }}>Step 03</span>
              <h3 style={{ fontSize: 18, marginTop: 6, marginBottom: 4 }}>AI Semantic Fit Scoring</h3>
              <p style={{ fontSize: 13, color: 'var(--gray-500)', margin: 0 }}>1–10 match score, strengths & gaps</p>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 28 }}>
            {/* ─── Column 1: Job Description ───────────────────────────────────── */}
            <div className="card" id="tour-job" style={{ background: '#fff', padding: 36 }}>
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
            <div className="card" id="tour-resumes" style={{ background: '#fff', padding: 36 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                <h2 style={{ fontSize: 24, letterSpacing: '-0.03em' }}>
                  02. Candidate Resumes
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
                    Ingested Candidates ({candidates.length})
                  </span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => setCandidates(SAMPLE_CANDIDATES)}
                      style={{ fontSize: 12 }}
                    >
                      Reset to Samples
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => setCandidates([])}
                      style={{ fontSize: 12, color: '#8b1a1a' }}
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 300, overflowY: 'auto', paddingRight: 4 }}>
                  {candidates.map((c, idx) => (
                    <div
                      key={c._id || idx}
                      className="ingested-candidate-item"
                      style={{
                        padding: '14px 18px',
                        border: '1px solid var(--border)',
                        borderRadius: 14,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: 'var(--card-subtle-bg)',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--black)' }}>
                          <FileText size={16} color="var(--gray-500)" />
                          <span style={{ color: 'var(--black)' }}>{c.name || c.fileName}</span>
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

                      <button
                        type="button"
                        onClick={() => setCandidates((prev) => prev.filter((_, i) => i !== idx))}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--gray-500)', fontSize: 16 }}
                        title="Remove candidate"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Screening Trigger Button */}
              <div style={{ marginTop: 28 }}>
                <label
                  htmlFor="blind-mode-toggle"
                  style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: 14, cursor: 'pointer' }}
                  title="Removes name, gender markers, college names, photo and contact details before the AI scores each resume"
                >
                  <input
                    id="blind-mode-toggle"
                    type="checkbox"
                    checked={blindMode}
                    onChange={(e) => setBlindMode(e.target.checked)}
                    disabled={isScreening}
                  />
                  Blind screening (hide name, gender, college and contact details from the AI)
                </label>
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
                      <Layers size={18} />
                      Run AI Semantic Fit Analysis ({candidates.length} Resumes)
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
                Ranking Candidate Batch with AI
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

              {/* Action Toolbar & Filters */}
              <div className="card" style={{ background: '#fff', padding: 28, marginBottom: 32 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
                  <div>
                    <h2 style={{ fontSize: 26, letterSpacing: '-0.04em', margin: 0 }}>
                      Shortlisted Candidates & Semantic Rankings
                    </h2>
                    <p style={{ margin: '6px 0 0 0', fontSize: 14, color: 'var(--gray-500)' }}>
                      Target Role: <strong>{jobTitle}</strong>
                    </p>
                  </div>

                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>

                    <button className="btn btn-secondary btn-sm" onClick={handleExportCSV} title="Download candidate shortlist as CSV spreadsheet">
                      <Download size={14} /> {exportedCSV ? '✓ Downloaded CSV' : 'Export CSV'}
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={handleExportJSON} title="Download candidate profiles and scores as JSON">
                      Export JSON
                    </button>
                    <button className="btn btn-primary btn-sm" onClick={handleCopySummary}>
                      {copiedSummary ? '✓ Copied Report' : 'Copy Shortlist Report'}
                    </button>
                  </div>
                </div>

                {/* Filter Controls */}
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
              </div>

              {/* Outreach toolbar: select candidates for the next round, then MAIL */}
              <div className="outreach-bar">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`select-check ${allVisibleSelected ? 'checked' : ''}`}
                    role="checkbox"
                    aria-checked={allVisibleSelected}
                    aria-label="Select all visible candidates"
                    onClick={toggleSelectAllVisible}
                    disabled={visibleStoredIds.length === 0}
                  >
                    {allVisibleSelected && <Check size={16} strokeWidth={3} />}
                  </button>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>
                      {selectedIds.size} selected for the next round
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--gray-500)' }}>
                      The other {Math.max(0, totalEvaluated - selectedIds.size)} get a polite regret email.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="filter-chip" style={{ fontSize: 12 }} onClick={() => selectByVerdict(['Strongly Recommended'])}>Pick strong</button>
                    <button type="button" className="filter-chip" style={{ fontSize: 12 }} onClick={() => selectByVerdict(['Strongly Recommended', 'Recommended'])}>Pick recommended+</button>
                    {selectedIds.size > 0 && (
                      <button type="button" className="filter-chip" style={{ fontSize: 12 }} onClick={() => setSelectedIds(new Set())}>Clear</button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-mail"
                  onClick={handleMailClick}
                  id="mail-btn"
                  title={isVerified ? 'Email the selected and remaining candidates' : 'Sign in with your email to send candidate emails'}
                >
                  {isVerified ? <Mail size={17} /> : <Lock size={16} />} MAIL
                  {!isVerified && <span className="mail-btn-hint">sign in</span>}
                </button>
              </div>
              {showMailModal && <MailModal onClose={() => setShowMailModal(false)} />}

              {/* Candidate Cards Grid */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                {filteredResults.length > 0 ? (
                  filteredResults.map(({ candidate, result }, index) => (
                    <CandidateCard
                      key={candidate._id || index}
                      candidate={candidate}
                      result={result}
                      rank={ranks.get(rankKey({ candidate }))?.rank ?? index + 1}
                      tied={ranks.get(rankKey({ candidate }))?.tied ?? false}
                      duplicates={duplicateMap.get(candidate._id) || []}
                      selectable={isStoredId(String(candidate._id))}
                      selected={selectedIds.has(String(candidate._id))}
                      onToggleSelect={() => toggleSelected(String(candidate._id))}
                      mailInfo={mailStatus[String(candidate._id)] || null}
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
            </div>
          )}
        </div>
      </main>

      {/* ─── Architecture & Pipeline Strip ─────────────────────────────────────── */}
      <section className="section" style={{ borderTop: '1px solid var(--border)', background: '#ffffff' }}>
        <div className="container">
          <div className="section-label">Screening Pipeline Architecture</div>
          <h2 className="section-heading" style={{ maxWidth: 900 }}>
            Automated multi-stage evaluation pipeline.
          </h2>

          <p className="section-description" style={{ maxWidth: 680, marginBottom: 48 }}>
            Each resume passes through an end-to-end extraction and evaluation workflow engineered for accuracy, transparency, and high throughput.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20 }}>
            <div className="card" style={{ padding: 28, background: '#fafafa' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gray-500)' }}>01 Ingestion</span>
              <h4 style={{ fontSize: 18, marginTop: 10, marginBottom: 8 }}>PDF & Text Parsing</h4>
              <p style={{ fontSize: 14, color: 'var(--gray-500)', lineHeight: 1.5, margin: 0 }}>
                Extracts text layers via native PDF parsers with Tesseract OCR fallback for scanned imagery.
              </p>
            </div>

            <div className="card" style={{ padding: 28, background: '#fafafa' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gray-500)' }}>02 Extraction</span>
              <h4 style={{ fontSize: 18, marginTop: 10, marginBottom: 8 }}>Structured Profiling</h4>
              <p style={{ fontSize: 14, color: 'var(--gray-500)', lineHeight: 1.5, margin: 0 }}>
                Gemini structures candidate skills, work timelines, education, and summaries into strongly typed JSON.
              </p>
            </div>

            <div className="card" style={{ padding: 28, background: '#fafafa' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gray-500)' }}>03 Reasoning</span>
              <h4 style={{ fontSize: 18, marginTop: 10, marginBottom: 8 }}>Semantic Matching</h4>
              <p style={{ fontSize: 14, color: 'var(--gray-500)', lineHeight: 1.5, margin: 0 }}>
                Compares qualifications against target job requirements, weighting production experience and engineering depth.
              </p>
            </div>

            <div className="card" style={{ padding: 28, background: '#fafafa' }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gray-500)' }}>04 Output</span>
              <h4 style={{ fontSize: 18, marginTop: 10, marginBottom: 8 }}>Rank & Justification</h4>
              <p style={{ fontSize: 14, color: 'var(--gray-500)', lineHeight: 1.5, margin: 0 }}>
                Produces 1–10 match score, verdict classification, verified evidence, and recruiter-ready summary.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

