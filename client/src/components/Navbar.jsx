import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Sparkles, FileText, GitCompare, History, UserCheck, User, Building2, ChevronDown, Check } from 'lucide-react';

export default function Navbar() {
  const { user, loading, role, setRole, testLogin, logout, setIsRoleModalOpen } = useAuth();
  const location = useLocation();

  const handleRoleToggle = (newRole) => {
    setRole(newRole);
  };

  return (
    <header className="navbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
        <Link to="/" className="navbar-brand" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{
            width: 28, height: 28, borderRadius: 8, background: '#0a0a0a',
            color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 14, fontWeight: 800
          }}>
            U
          </div>
          <span>Unthinkable</span> <strong style={{ color: '#0a0a0a' }}>Screener</strong>
        </Link>

        {/* ─── Role Switcher Segmented Control ─────────────────────────────── */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          background: 'var(--gray-200)',
          borderRadius: 999,
          padding: 3,
          gap: 2,
        }}>
          <button
            onClick={() => handleRoleToggle('job_seeker')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 999,
              border: 'none',
              fontSize: 13,
              fontWeight: role === 'job_seeker' ? 700 : 500,
              cursor: 'pointer',
              background: role === 'job_seeker' ? '#fff' : 'transparent',
              color: role === 'job_seeker' ? '#0a0a0a' : 'var(--gray-500)',
              boxShadow: role === 'job_seeker' ? '0 2px 8px rgba(0,0,0,0.08)' : 'none',
              transition: 'all 0.2s ease',
            }}
          >
            <User size={14} /> Job Seeker
          </button>

          <button
            onClick={() => handleRoleToggle('recruiter')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 14px',
              borderRadius: 999,
              border: 'none',
              fontSize: 13,
              fontWeight: role === 'recruiter' ? 700 : 500,
              cursor: 'pointer',
              background: role === 'recruiter' ? '#fff' : 'transparent',
              color: role === 'recruiter' ? '#0a0a0a' : 'var(--gray-500)',
              boxShadow: role === 'recruiter' ? '0 2px 8px rgba(0,0,0,0.08)' : 'none',
              transition: 'all 0.2s ease',
            }}
          >
            <Building2 size={14} /> HR Recruiter
          </button>
        </div>

        {/* Navigation links */}
        <nav style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <Link
            to="/"
            className={`nav-link ${location.pathname === '/' ? 'active' : ''}`}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: location.pathname === '/' ? 700 : 500 }}
          >
            <Sparkles size={15} /> {role === 'job_seeker' ? 'Check My Resume' : 'Bulk Screener'}
          </Link>
          <Link
            to="/compare"
            className={`nav-link ${location.pathname === '/compare' ? 'active' : ''}`}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: location.pathname === '/compare' ? 700 : 500 }}
          >
            <GitCompare size={15} /> Resume Version Diff
          </Link>
          {role === 'recruiter' && (
            <Link
              to="/history"
              className={`nav-link ${location.pathname === '/history' ? 'active' : ''}`}
              style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: location.pathname === '/history' ? 700 : 500 }}
            >
              <History size={15} /> Candidate DB
            </Link>
          )}
        </nav>
      </div>

      <div className="navbar-right">
        <div style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '4px 12px', background: '#e6f4ed', borderRadius: 999,
          fontSize: 12, fontWeight: 600, color: '#0a6640'
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#0a6640' }} />
          Gemini 3.6 Flash Active
        </div>

        {!loading && (
          user ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                onClick={() => setIsRoleModalOpen(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '4px 12px', background: 'var(--gray-100)',
                  borderRadius: 999, fontSize: 13, fontWeight: 600,
                  cursor: 'pointer',
                }}
                title="Click to edit profile or change role"
              >
                <UserCheck size={14} color="#0a6640" />
                {user.name || (role === 'recruiter' ? 'Recruiter' : 'Job Seeker')}
              </div>
              <button className="btn btn-ghost btn-sm" onClick={logout}>
                Sign out
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setIsRoleModalOpen(true)}
              >
                Sign In / Role
              </button>
              <button
                className="btn btn-test btn-sm"
                onClick={() => testLogin(role)}
                id="nav-test-btn"
              >
                ⚡ {role === 'recruiter' ? 'Demo Recruiter' : 'Demo Candidate'}
              </button>
            </div>
          )
        )}
      </div>
    </header>
  );
}
