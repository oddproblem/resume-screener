import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { User, Building2, Sparkles, Check, ArrowRight, X } from 'lucide-react';

export default function RoleModal({ isOpen, onClose }) {
  const { role, setRole, signup, testLogin, user } = useAuth();
  const [selectedRole, setSelectedRole] = useState(role);
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSave = async (e) => {
    e?.preventDefault();
    setIsSubmitting(true);
    try {
      if (email.trim() && name.trim()) {
        await signup(name, email, selectedRole);
      } else {
        await setRole(selectedRole);
      }
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickDemo = async (demoRole) => {
    setIsSubmitting(true);
    try {
      await testLogin(demoRole);
      onClose();
    } catch (err) {
      console.error(err);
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
          maxWidth: 620,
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
              width: 48,
              height: 48,
              borderRadius: 14,
              background: '#0a0a0a',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px auto',
              fontSize: 22,
              fontWeight: 800,
            }}
          >
            U
          </div>
          <h2 style={{ fontSize: 28, letterSpacing: '-0.04em', margin: '0 0 8px 0' }}>
            Choose Your Platform Experience
          </h2>
          <p style={{ color: 'var(--gray-500)', fontSize: 15, margin: 0 }}>
            Select how you want to use the Unthinkable Smart Resume Screener. You can toggle this anytime in the header.
          </p>
        </div>

        {/* Two Role Options */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 28 }}>
          {/* Job Seeker Option */}
          <div
            onClick={() => setSelectedRole('job_seeker')}
            style={{
              border: selectedRole === 'job_seeker' ? '2.5px solid #0a0a0a' : '1px solid var(--gray-300)',
              borderRadius: 20,
              padding: 24,
              cursor: 'pointer',
              background: selectedRole === 'job_seeker' ? '#fafafa' : '#fff',
              position: 'relative',
              transition: 'all 0.2s ease',
            }}
          >
            {selectedRole === 'job_seeker' && (
              <div
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  background: '#0a0a0a',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Check size={13} strokeWidth={3} />
              </div>
            )}
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: '#e8f0fb',
                color: '#1a4f99',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 14,
              }}
            >
              <User size={20} />
            </div>
            <h4 style={{ fontSize: 18, margin: '0 0 6px 0' }}>Job Seeker</h4>
            <p style={{ fontSize: 13, color: 'var(--gray-500)', margin: 0, lineHeight: 1.45 }}>
              Check your single resume against any JD, get match scores, strengths, gaps & compare resume versions.
            </p>
          </div>

          {/* HR / Recruiter Option */}
          <div
            onClick={() => setSelectedRole('recruiter')}
            style={{
              border: selectedRole === 'recruiter' ? '2.5px solid #0a0a0a' : '1px solid var(--gray-300)',
              borderRadius: 20,
              padding: 24,
              cursor: 'pointer',
              background: selectedRole === 'recruiter' ? '#fafafa' : '#fff',
              position: 'relative',
              transition: 'all 0.2s ease',
            }}
          >
            {selectedRole === 'recruiter' && (
              <div
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  background: '#0a0a0a',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Check size={13} strokeWidth={3} />
              </div>
            )}
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 10,
                background: '#e6f4ed',
                color: '#0a6640',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 14,
              }}
            >
              <Building2 size={20} />
            </div>
            <h4 style={{ fontSize: 18, margin: '0 0 6px 0' }}>HR / Recruiter</h4>
            <p style={{ fontSize: 13, color: 'var(--gray-500)', margin: 0, lineHeight: 1.45 }}>
              Upload multiple resumes in bulk, rank candidates, filter by fit score & export shortlists.
            </p>
          </div>
        </div>

        {/* Optional Account Creation Form */}
        <form onSubmit={handleSave}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 20 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--gray-700)', marginBottom: 4 }}>
                Your Name (Optional):
              </label>
              <input
                type="text"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Alex Smith"
                style={{ padding: '10px 14px', fontSize: 14 }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--gray-700)', marginBottom: 4 }}>
                Email Address (Optional):
              </label>
              <input
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@example.com"
                style={{ padding: '10px 14px', fontSize: 14 }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting}
              style={{ flex: 1, minHeight: 48, fontSize: 15 }}
            >
              {isSubmitting ? 'Saving...' : `Continue as ${selectedRole === 'recruiter' ? 'HR Recruiter' : 'Job Seeker'}`}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handleQuickDemo(selectedRole)}
              disabled={isSubmitting}
              style={{ minHeight: 48, fontSize: 14 }}
            >
              ⚡ Instant Demo Account
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
