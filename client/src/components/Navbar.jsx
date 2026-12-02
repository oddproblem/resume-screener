import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Logo from './Logo';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useScreening } from '../context/ScreeningContext';
import { Database, Building2, Menu, X, ShieldCheck, Sun, Moon, RefreshCw } from 'lucide-react';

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

  // The hint floats over page content (including the sticky MAIL bar), so hide it once the user scrolls
  useEffect(() => {
    if (!showDemoHint) return;
    const hide = () => setShowDemoHint(false);
    window.addEventListener('scroll', hide, { once: true, passive: true });
    return () => window.removeEventListener('scroll', hide);
  }, [showDemoHint]);

  const closeMobile = () => setMobileMenuOpen(false);

  return (
    <header className="navbar">
      {/* ─── Brand + Desktop Nav ─────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
        <Link to="/" className="navbar-brand" style={{ display: 'flex', alignItems: 'center', gap: 8 }} onClick={closeMobile}>
          <Logo size={30} />
        </Link>

        {/* Desktop-only nav links */}
        <nav className="nav-desktop" style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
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
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '4px 12px', borderRadius: 999,
                background: 'rgba(99, 102, 241, 0.15)', color: '#6366f1',
                fontSize: 12.5, fontWeight: 700, textDecoration: 'none',
                animation: 'pulse 2s infinite',
              }}
              title="Screening active — click to view"
            >
              <RefreshCw size={13} style={{ animation: 'spin 1.5s linear infinite' }} />
              <span>Screening ({screeningProgress}%)</span>
            </Link>
          )}
        </nav>
      </div>

      {/* ─── Desktop Right Side ───────────────────────────────────────────── */}
      <div className="navbar-right">
        <button
          onClick={toggleTheme}
          className="theme-toggle-btn"
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} mode`}
          aria-label="Toggle dark/light theme"
          style={{
            background: 'var(--gray-100)', border: '1px solid var(--border)',
            borderRadius: '50%', width: 38, height: 38,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', color: 'var(--black)', transition: 'all 0.25s ease',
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
                  cursor: 'pointer', border: '1px solid var(--gray-300)',
                }}
                title="Click to edit recruiter profile"
              >
                <ShieldCheck size={15} color="#0a6640" />
                <span>{user.name || 'HR Recruiter'}</span>
              </div>
              <button className="btn btn-ghost btn-sm" onClick={logout}>Sign out</button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setIsRoleModalOpen(true)}>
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
                      position: 'absolute', top: 'calc(100% + 8px)', left: '50%',
                      transform: 'translateX(-50%)', background: 'var(--modal-bg)',
                      border: '1px solid var(--border)', padding: '8px 10px',
                      borderRadius: 8, boxShadow: '0 8px 20px rgba(0,0,0,0.12)',
                      fontSize: 13, color: 'var(--black)', whiteSpace: 'nowrap', zIndex: 40,
                    }}
                    onClick={() => { setShowDemoHint(false); sessionStorage.setItem('demo_hint_dismissed', '1'); }}
                  >
                    <div style={{ position: 'absolute', top: '-8px', left: '50%', transform: 'translateX(-50%)', width: 0, height: 0, borderLeft: '8px solid transparent', borderRight: '8px solid transparent', borderBottom: '8px solid var(--modal-bg)' }} />
                    <strong style={{ display: 'block', marginBottom: 4 }}>Demo HR Login</strong>
                    Quick demo session — try now
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </div>

      {/* ─── Hamburger (mobile only) ──────────────────────────────────────── */}
      <button
        className="nav-mobile-toggle"
        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        aria-label="Toggle navigation menu"
      >
        {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
      </button>

      {/* ─── Mobile Drawer ────────────────────────────────────────────────── */}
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

          {isScreening && (
            <Link to="/" onClick={closeMobile} style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '8px 0', color: '#6366f1', fontSize: 15, fontWeight: 700, textDecoration: 'none',
            }}>
              <RefreshCw size={15} style={{ animation: 'spin 1.5s linear infinite' }} />
              Screening ({screeningProgress}%)
            </Link>
          )}

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Theme toggle */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 14, color: 'var(--gray-500)' }}>{theme === 'dark' ? 'Dark mode' : 'Light mode'}</span>
              <button
                onClick={toggleTheme}
                style={{
                  background: 'var(--gray-100)', border: '1px solid var(--border)',
                  borderRadius: '50%', width: 36, height: 36,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer', color: 'var(--black)',
                }}
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun size={16} color="#fbbf24" /> : <Moon size={16} color="#4b5563" />}
              </button>
            </div>

            {/* Auth buttons */}
            {!loading && (
              user ? (
                <>
                  <div
                    onClick={() => { setIsRoleModalOpen(true); closeMobile(); }}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 8,
                      padding: '10px 14px', background: 'var(--gray-100)',
                      borderRadius: 10, fontSize: 14, fontWeight: 600,
                      cursor: 'pointer', border: '1px solid var(--gray-300)',
                    }}
                  >
                    <ShieldCheck size={16} color="#0a6640" />
                    {user.name || 'HR Recruiter'}
                  </div>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => { logout(); closeMobile(); }}
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => { setIsRoleModalOpen(true); closeMobile(); }}
                    style={{ width: '100%', justifyContent: 'center' }}
                  >
                    HR Profile
                  </button>
                  <button
                    className="btn btn-test btn-sm"
                    onClick={() => { setShowDemoHint(false); sessionStorage.setItem('demo_hint_dismissed', '1'); testLogin(); closeMobile(); }}
                    style={{ width: '100%', justifyContent: 'center', display: 'flex', alignItems: 'center', gap: 6 }}
                  >
                    <Building2 size={13} /> Demo HR Lead
                  </button>
                </>
              )
            )}
          </div>
        </div>
      )}
    </header>
  );
}
