import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useScreening } from '../context/ScreeningContext';
import { Layers, Database, UserCheck, Building2, Menu, X, ShieldCheck, Sun, Moon, RefreshCw } from 'lucide-react';

export default function Navbar() {
  const { user, loading, testLogin, logout, setIsRoleModalOpen } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { isScreening, screeningProgress } = useScreening();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showDemoHint, setShowDemoHint] = useState(() => {
    try {
      return !sessionStorage.getItem('demo_hint_dismissed');
    } catch {
      return true;
    }
  });

  const closeMobile = () => setMobileMenuOpen(false);

  return (
    <header className="navbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
        <Link to="/" className="navbar-brand" style={{ display: 'flex', alignItems: 'center', gap: 8 }} onClick={closeMobile}>
          <div style={{
            width: 30, height: 30, borderRadius: 8, background: 'var(--brand-icon-bg, #0a0a0a)',
            color: 'var(--brand-icon-color, #fff)', display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 15, fontWeight: 800
          }}>
            U
          </div>
          <span>Unthinkable</span> <strong style={{ color: 'var(--black)' }}>HR Screener</strong>
        </Link>

        {/* Navigation links (Desktop) */}
        <nav
          className="nav-desktop"
          style={{ display: 'flex', alignItems: 'center', gap: 20, ...(mobileMenuOpen ? { display: 'none' } : {}) }}
        >
          <Link
            to="/history"
            className={`nav-link ${location.pathname === '/history' ? 'active' : ''}`}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: location.pathname === '/history' ? 700 : 500 }}
          >
            <Database size={15} /> Candidate DB
          </Link>

          {isScreening && (
            <Link
              to="/"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '4px 12px',
                borderRadius: 999,
                background: 'rgba(99, 102, 241, 0.15)',
                color: '#6366f1',
                fontSize: 12.5,
                fontWeight: 700,
                textDecoration: 'none',
                animation: 'pulse 2s infinite'
              }}
              title="Screening session active in background — click to view"
            >
              <RefreshCw size={13} style={{ animation: 'spin 1.5s linear infinite' }} />
              <span>Screening ({screeningProgress}%)</span>
            </Link>
          )}
        </nav>
      </div>

      <div className="navbar-right" style={mobileMenuOpen ? { display: 'none' } : {}}>
        {/* Dark/Light Mode Toggle Button */}
        <button
          onClick={toggleTheme}
          className="theme-toggle-btn"
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
          aria-label="Toggle dark/light theme"
          style={{
            background: 'var(--gray-100)',
            border: '1px solid var(--border)',
            borderRadius: '50%',
            width: 38,
            height: 38,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: 'var(--black)',
            transition: 'all 0.25s ease',
          }}
        >
          {theme === 'dark' ? <Sun size={17} color="#fbbf24" /> : <Moon size={17} color="#4b5563" />}
        </button>



        {!loading && (
          user ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                onClick={() => setIsRoleModalOpen(true)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  padding: '5px 14px', background: 'var(--gray-100)',
                  borderRadius: 999, fontSize: 13, fontWeight: 600,
                  cursor: 'pointer',
                  border: '1px solid var(--gray-300)'
                }}
                title="Click to edit recruiter profile"
              >
                <ShieldCheck size={15} color="#0a6640" />
                <span>{user.name || 'HR Recruiter'}</span>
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
                HR Profile
              </button>
              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                <button
                  className="btn btn-test btn-sm"
                  onClick={() => { setShowDemoHint(false); sessionStorage.setItem('demo_hint_dismissed', '1'); testLogin(); }}
                  id="nav-test-btn"
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Building2 size={13} /> Demo HR Lead
                </button>

                {showDemoHint && (
                  <div
                    role="note"
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 8px)',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      background: '#fff',
                      border: '1px solid var(--border)',
                      padding: '8px 10px',
                      borderRadius: 8,
                      boxShadow: '0 8px 20px rgba(0,0,0,0.12)',
                      fontSize: 13,
                      color: 'var(--black)',
                      whiteSpace: 'nowrap',
                      zIndex: 40,
                    }}
                    onClick={() => { setShowDemoHint(false); sessionStorage.setItem('demo_hint_dismissed', '1'); }}
                  >
                    <div style={{ position: 'absolute', top: '-8px', left: '50%', transform: 'translateX(-50%)', width: 0, height: 0, borderLeft: '8px solid transparent', borderRight: '8px solid transparent', borderBottom: '8px solid #fff' }} />
                    <strong style={{ display: 'block', marginBottom: 4 }}>Demo HR Login</strong>
                    Quick demo session — try now
                  </div>
                )}
              </div>
            </div>
          )
        )}

        {/* Mobile Hamburger Toggle Button */}
        <button
          className="nav-mobile-toggle"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* ─── Mobile Drawer Menu ────────────────────────────────────────────── */}
      {mobileMenuOpen && (
        <div className="nav-mobile-drawer">
          <Link
            to="/history"
            className={`nav-link ${location.pathname === '/history' ? 'active' : ''}`}
            onClick={closeMobile}
            style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 16, padding: '8px 0', fontWeight: location.pathname === '/history' ? 700 : 500 }}
          >
            <Database size={18} /> Candidate DB
          </Link>


        </div>
      )}
    </header>
  );
}

