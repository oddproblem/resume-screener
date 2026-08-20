import { useState, useEffect } from 'react';
import { Database, FileText, Trash2, RefreshCw, Sparkles, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function HistoryPage() {
  const { user } = useAuth();
  const [candidates, setCandidates] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCandidate, setSelectedCandidate] = useState(null);

  const fetchData = async () => {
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
  }, []);

  const handleDeleteCandidate = async (id) => {
    try {
      await api.delete(`/api/candidates/${id}`);
      setCandidates((prev) => prev.filter((c) => c._id !== id));
      if (selectedCandidate?._id === id) setSelectedCandidate(null);
    } catch (err) {
      console.error('Delete error:', err);
    }
  };

  return (
    <div className="history-page" style={{ paddingTop: 140, paddingBottom: 100 }}>
      <div className="container">
        <div className="section-label" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Database size={15} /> MongoDB Persistence
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
          <h1 className="section-heading" style={{ maxWidth: 700, margin: 0 }}>
            Candidate & Job Repository
          </h1>
          <button className="btn btn-secondary btn-sm" onClick={fetchData}>
            <RefreshCw size={14} /> Refresh Records
          </button>
        </div>

        <p className="section-description" style={{ maxWidth: 700, fontSize: 18, marginBottom: 40 }}>
          All parsed candidate profiles and target job criteria are stored in MongoDB with GridFS attachment backing.
        </p>

        {loading ? (
          <div className="card" style={{ padding: 60, textAlign: 'center', background: '#fff' }}>
            <div className="spinner" style={{ margin: '0 auto 16px auto' }} />
            <p style={{ color: 'var(--gray-500)' }}>Connecting to MongoDB cluster...</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 32 }}>
            {/* Candidates Column */}
            <div className="card" style={{ background: '#fff', padding: 32 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                <h3 style={{ fontSize: 20 }}>Stored Candidates ({candidates.length})</h3>
                <span className="badge badge-strong">MongoDB Active</span>
              </div>

              {candidates.length === 0 ? (
                <div style={{ padding: '30px 20px', textAlign: 'center', color: 'var(--gray-500)', fontSize: 14 }}>
                  No candidate resumes stored in MongoDB yet. Run a screening session or upload files on the main page to populate records.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 440, overflowY: 'auto' }}>
                  {candidates.map((c) => (
                    <div
                      key={c._id}
                      onClick={() => setSelectedCandidate(c)}
                      style={{
                        padding: 16,
                        borderRadius: 14,
                        border: selectedCandidate?._id === c._id ? '2px solid #0a0a0a' : '1px solid var(--gray-200)',
                        background: selectedCandidate?._id === c._id ? 'var(--gray-100)' : '#fff',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 15 }}>{c.name || c.fileName}</div>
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
                        style={{ background: 'none', border: 'none', color: '#999', cursor: 'pointer' }}
                        title="Delete candidate"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Candidate Details Inspector */}
            <div className="card" style={{ background: '#fff', padding: 32 }}>
              <h3 style={{ fontSize: 20, marginBottom: 20 }}>Record Inspector</h3>
              {selectedCandidate ? (
                <div>
                  <h4 style={{ fontSize: 22, margin: '0 0 6px 0' }}>{selectedCandidate.name || selectedCandidate.fileName}</h4>
                  <div style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 16 }}>
                    {selectedCandidate.email} · {selectedCandidate.phone || 'No phone'} · v{selectedCandidate.version || 1}
                  </div>

                  {selectedCandidate.summary && (
                    <div style={{ padding: 14, background: 'var(--gray-100)', borderRadius: 12, fontSize: 13, lineHeight: 1.5, marginBottom: 16 }}>
                      {selectedCandidate.summary}
                    </div>
                  )}

                  {selectedCandidate.skills?.length > 0 && (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--gray-500)', marginBottom: 6 }}>
                        Skills ({selectedCandidate.skills.length})
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {selectedCandidate.skills.map((s, i) => (
                          <span key={i} className="skill-tag">{s}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{ fontSize: 12, color: '#888' }}>
                    Document ID: <code>{selectedCandidate._id}</code>
                  </div>
                </div>
              ) : (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--gray-500)', fontSize: 14 }}>
                  Select a candidate from the left list to inspect their parsed MongoDB document.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
