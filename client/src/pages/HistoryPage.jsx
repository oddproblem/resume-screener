import { useState, useEffect } from 'react';
import { Database, FileText, Trash2, RefreshCw, Lock, Sparkles, UserCheck, Briefcase, GraduationCap, AlertTriangle } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useScreening } from '../context/ScreeningContext';

export default function HistoryPage() {
  const { user, testLogin, setIsRoleModalOpen } = useAuth();
  const { clearDatabase: contextClearDatabase } = useScreening();
  const [candidates, setCandidates] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCandidate, setSelectedCandidate] = useState(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  const fetchData = async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [candRes, jobRes] = await Promise.all([
        api.get('/api/candidates').catch(() => ({ data: { candidates: [] } })),
        api.get('/api/jobs').catch(() => ({ data: { jobs: [] } })),
      ]);
      setCandidates(candRes.data.candidates || []);
      setJobs(jobRes.data.jobs || []);
    } catch (err) {
      console.error('Failed to fetch history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [user]);

  const handleDeleteCandidate = async (id) => {
    try {
      await api.delete(`/api/candidates/${id}`);
      setCandidates((prev) => prev.filter((c) => c._id !== id));
      if (selectedCandidate?._id === id) setSelectedCandidate(null);
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  const handleClearDatabase = async () => {
    setIsClearing(true);
    try {
      await contextClearDatabase();
      setCandidates([]);
      setJobs([]);
      setSelectedCandidate(null);
    } catch (err) {
      console.error('Failed to clear database:', err);
    } finally {
      setIsClearing(false);
      setShowClearConfirm(false);
    }
  };

  return (
    <div className="history-page" style={{ paddingTop: 140, paddingBottom: 100 }}>
      <div className="container">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
          <div>
            <h1 className="section-heading" style={{ maxWidth: 700, margin: 0, color: 'var(--black)' }}>
              Candidate & Job Repository
            </h1>
            <p className="section-description" style={{ maxWidth: 700, fontSize: 16, margin: '8px 0 0 0', color: 'var(--gray-500)' }}>
              Persistent storage of parsed candidate profiles, technical qualifications, and target role criteria.
            </p>
          </div>
          {user && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button className="btn btn-secondary btn-sm" onClick={fetchData}>
                <RefreshCw size={14} /> Refresh Records
              </button>
              <button
                className="btn btn-sm"
                onClick={() => setShowClearConfirm(true)}
                style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  color: '#ef4444',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <Trash2 size={14} /> Clear Database
              </button>
            </div>
          )}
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
                Clear Entire Database?
              </h3>
              <p style={{ fontSize: 14, color: 'var(--gray-500)', lineHeight: 1.5, margin: '0 0 24px 0' }}>
                This will permanently delete all candidate profiles, screening results, and saved jobs from MongoDB. This action cannot be undone.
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

        {/* ─── Non-Logged In Gate Banner ─────────────────────────────────────────── */}
        {!user ? (
          <div
            className="card"
            style={{
              padding: '48px 36px',
              textAlign: 'center',
              background: 'var(--card-bg)',
              border: '1px solid var(--border)',
              borderRadius: 24,
              boxShadow: 'var(--shadow-md)',
              maxWidth: 680,
              margin: '40px auto 0 auto',
            }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: 'var(--card-subtle-bg)',
                border: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 20px auto',
                color: 'var(--black)',
              }}
            >
              <Lock size={28} />
            </div>

            <h2 style={{ fontSize: 24, fontWeight: 700, margin: '0 0 10px 0', color: 'var(--black)', letterSpacing: '-0.02em' }}>
              Candidate Database Storage Restricted
            </h2>

            <p style={{ color: 'var(--gray-500)', fontSize: 15, lineHeight: 1.6, maxWidth: 520, margin: '0 auto 28px auto' }}>
              Database persistence is disabled for guest sessions. Please <strong>log in</strong> to store, organize, and inspect candidate profiles across screening sessions.
            </p>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 14, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  await testLogin();
                }}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 24px', fontSize: 14 }}
              >
                <Sparkles size={16} /> Instant Demo HR Login
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsRoleModalOpen(true)}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 24px', fontSize: 14 }}
              >
                <UserCheck size={16} /> Log In / Sign Up
              </button>
            </div>
          </div>
        ) : loading ? (
          <div className="card" style={{ padding: 60, textAlign: 'center', background: 'var(--card-bg)', border: '1px solid var(--border)' }}>
            <div className="spinner" style={{ margin: '0 auto 16px auto' }} />
            <p style={{ color: 'var(--gray-500)' }}>Loading candidate repository...</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 32 }}>
            {/* Candidates Column */}
            <div className="card" style={{ background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: 20, padding: 28 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                <h3 style={{ fontSize: 18, fontWeight: 700, color: 'var(--black)', margin: 0 }}>
                  Stored Candidates ({candidates.length})
                </h3>
              </div>

              {candidates.length === 0 ? (
                <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--gray-500)', fontSize: 14 }}>
                  No candidate resumes stored yet. Run a screening session or upload resumes on the bulk screener page to populate database records.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 480, overflowY: 'auto' }}>
                  {candidates.map((c) => {
                    const isSelected = selectedCandidate?._id === c._id;
                    return (
                      <div
                        key={c._id}
                        onClick={() => setSelectedCandidate(c)}
                        style={{
                          padding: '14px 16px',
                          borderRadius: 14,
                          border: isSelected ? '2px solid var(--black)' : '1px solid var(--border)',
                          background: isSelected ? 'var(--card-subtle-bg)' : 'var(--card-bg)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          transition: 'all 0.2s ease',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 15, color: 'var(--black)' }}>
                            {c.name || c.fileName}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2 }}>
                            {c.email || c.fileName} · v{c.version || 1}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCandidate(c._id);
                          }}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--gray-500)',
                            cursor: 'pointer',
                            padding: 6,
                            borderRadius: 6,
                          }}
                          title="Delete candidate"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Candidate Details Inspector */}
            <div className="card" style={{ background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: 20, padding: 28 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700, color: 'var(--black)', margin: '0 0 20px 0' }}>
                Record Inspector
              </h3>
              {selectedCandidate ? (
                <div>
                  <h4 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 6px 0', color: 'var(--black)' }}>
                    {selectedCandidate.name || selectedCandidate.fileName}
                  </h4>
                  <div style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 16 }}>
                    {selectedCandidate.email} · {selectedCandidate.phone || 'No phone'} · v{selectedCandidate.version || 1}
                  </div>

                  {selectedCandidate.summary && (
                    <div style={{ padding: 14, background: 'var(--card-subtle-bg)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 13.5, lineHeight: 1.6, color: 'var(--black)', marginBottom: 16 }}>
                      {selectedCandidate.summary}
                    </div>
                  )}

                  {selectedCandidate.skills?.length > 0 && (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--gray-500)', marginBottom: 8, letterSpacing: '0.06em' }}>
                        Skills ({selectedCandidate.skills.length})
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {selectedCandidate.skills.map((s, i) => (
                          <span key={i} className="skill-tag" style={{ fontWeight: 500 }}>
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedCandidate.experience?.length > 0 && (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--gray-500)', marginBottom: 8, letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Briefcase size={13} /> Experience ({selectedCandidate.experience.length})
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {selectedCandidate.experience.map((exp, i) => (
                          <div key={i} style={{ padding: '10px 14px', background: 'var(--card-subtle-bg)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 13, color: 'var(--black)' }}>
                            <strong>{exp.role}</strong> {exp.company && <span>@ {exp.company}</span>} <span style={{ color: 'var(--gray-500)', fontSize: 12 }}>({exp.duration})</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedCandidate.education?.length > 0 && (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--gray-500)', marginBottom: 8, letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <GraduationCap size={13} /> Education
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {selectedCandidate.education.map((edu, i) => (
                          <div key={i} style={{ fontSize: 13, color: 'var(--black)' }}>
                            🎓 <strong>{edu.degree}</strong> {edu.institution && <span>· {edu.institution}</span>} {edu.year && <span>({edu.year})</span>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 20 }}>
                    MongoDB Document ID: <code style={{ background: 'var(--card-subtle-bg)', padding: '2px 6px', borderRadius: 4, color: 'var(--black)' }}>{selectedCandidate._id}</code>
                  </div>
                </div>
              ) : (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--gray-500)', fontSize: 14 }}>
                  Select a candidate from the list on the left to inspect their parsed profile.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
