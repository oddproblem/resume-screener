import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Building2, X, Sparkles } from 'lucide-react';

export default function RoleModal({ isOpen, onClose }) {
  const { signup, testLogin, user } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [company, setCompany] = useState('Enterprise Talent Team');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  if (!isOpen) return null;

  const handleSave = async (e) => {
    e?.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      if (email.trim() && name.trim()) {
        await signup(name, email, company);
      }
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickDemo = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await testLogin();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        background: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        className="card"
        style={{
          background: '#fff',
          maxWidth: 540,
          width: '100%',
          padding: 40,
          borderRadius: 28,
          boxShadow: '0 20px 60px rgba(0,0,0,0.2)',
          position: 'relative',
        }}
      >
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: 24,
            right: 24,
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: '#888',
          }}
        >
          <X size={20} />
        </button>

        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 16,
              background: '#0a0a0a',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px auto',
              fontSize: 24,
              fontWeight: 800,
            }}
          >
            U
          </div>
          <h2 style={{ fontSize: 26, letterSpacing: '-0.04em', margin: '0 0 8px 0' }}>
            HR Recruiter Workspace Profile
          </h2>
          <p style={{ color: 'var(--gray-500)', fontSize: 14, margin: 0, lineHeight: 1.5 }}>
            Configure your enterprise talent screener identity or use the one-click demo session to evaluate candidate batches.
          </p>
        </div>

        {/* HR Lead Feature Highlight Banner */}
        <div style={{
          padding: '16px 20px',
          background: '#e6f4ed',
          borderRadius: 16,
          border: '1px solid #b7e4c7',
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          marginBottom: 24
        }}>
          <div style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: '#0a6640',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Building2 size={18} />
          </div>
          <div style={{ fontSize: 13, color: '#0a6640', lineHeight: 1.4 }}>
            <strong>Enterprise Screening Mode Active:</strong> Batch PDF ingestion, automated OCR parsing, Gemini 2.5 Flash candidate rankings, and shortlists.
          </div>
        </div>

        {/* Recruiter Profile Form */}
        <form onSubmit={handleSave}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 24 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--gray-700)', marginBottom: 4 }}>
                Recruiter Name:
              </label>
              <input
                type="text"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sarah Jenkins"
                style={{ padding: '10px 14px', fontSize: 14 }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--gray-700)', marginBottom: 4 }}>
                Corporate Work Email:
              </label>
              <input
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="sarah.jenkins@company.com"
                style={{ padding: '10px 14px', fontSize: 14 }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--gray-700)', marginBottom: 4 }}>
                Company / Organization:
              </label>
              <input
                type="text"
                className="input"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Acme Talent Team"
                style={{ padding: '10px 14px', fontSize: 14 }}
              />
            </div>
          </div>

          {error && (
            <div role="alert" style={{ marginBottom: 14, padding: '10px 14px', background: '#fce8e8', color: '#8b1a1a', borderRadius: 10, fontSize: 13 }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
              style={{ flex: 1, minWidth: 180, minHeight: 48, fontSize: 15 }}
            >
              {isSubmitting ? 'Saving...' : 'Save Recruiter Profile'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleQuickDemo}
              disabled={isSubmitting}
              style={{ minHeight: 48, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <Sparkles size={15} /> Instant HR Demo
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

