import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { X, Sparkles, Mail, ArrowLeft, KeyRound, LogOut, Lock } from 'lucide-react';
import { LogoMark } from './Logo';

/**
 * Recruiter sign-in: email → 6-digit code → signed in. New emails get an account automatically.
 * Signed-in recruiters see their profile here instead.
 */
export default function RoleModal({ isOpen, onClose }) {
  const { requestOtp, verifyOtp, updateProfile, testLogin, logout, user, authReason } = useAuth();
  const signedIn = Boolean(user && !user.isTest);

  // The modal is mounted only while open (App.jsx), so these start fresh every time
  const real = user && !user.isTest ? user : null;
  const [step, setStep] = useState('email'); // 'email' | 'code'
  const [name, setName] = useState(real?.name || '');
  const [email, setEmail] = useState(real?.email || '');
  const [company, setCompany] = useState(real?.company && real.company !== 'Enterprise HR' ? real.company : '');
  const [code, setCode] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [devConsole, setDevConsole] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const codeRef = useRef(null);

  // Resend countdown
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (step === 'code') codeRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
      const retry = err.response?.data?.retryAfter;
      if (retry) setResendIn(retry);
    } finally {
      setBusy(false);
    }
  };

  const sendCode = (e) => {
    e?.preventDefault();
    run(async () => {
      const data = await requestOtp({ email: email.trim(), name: name.trim(), company: company.trim() });
      setDevConsole(Boolean(data.devConsole));
      setResendIn(data.resendIn || 60);
      setCode('');
      setStep('code');
    });
  };

  const submitCode = (value = code) => {
    if (value.length !== 6 || busy) return;
    run(async () => {
      await verifyOtp(email.trim(), value);
      onClose();
    });
  };

  const onCodeChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    if (digits.length === 6) submitCode(digits);
  };

  const saveProfile = (e) => {
    e.preventDefault();
    run(async () => {
      await updateProfile({ name: name.trim(), company: company.trim() });
      onClose();
    });
  };

  const field = (label, props) => (
    <label className="auth-field">
      <span>{label}</span>
      <input className="input" {...props} />
    </label>
  );

  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <div className="modal-card auth-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button type="button" className="icon-btn auth-close" onClick={onClose} disabled={busy} aria-label="Close">
          <X size={18} />
        </button>

        <div className="auth-head">
          <LogoMark size={48} />
          {signedIn ? (
            <>
              <h2 id="auth-title">Your recruiter profile</h2>
              <p>Signed in as <strong>{user.email}</strong></p>
            </>
          ) : step === 'email' ? (
            <>
              <h2 id="auth-title">Sign in to HRez</h2>
              <p>No password needed. We'll email you a 6-digit code. New here? The same code creates your account.</p>
            </>
          ) : (
            <>
              <h2 id="auth-title">Check your email</h2>
              <p>
                We sent a code to <strong>{email}</strong>. It expires in 10 minutes.
                {devConsole && <><br /><span className="auth-dev">Dev mode: Gmail isn't configured, so the code is printed in the server console.</span></>}
              </p>
            </>
          )}
        </div>

        {authReason && !signedIn && (
          <div className="mail-alert auth-reason" role="status">
            <Lock size={15} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>{authReason}</span>
          </div>
        )}
        {error && <div className="mail-alert mail-alert-bad" role="alert">{error}</div>}

        {signedIn ? (
          <form onSubmit={saveProfile} className="auth-form">
            {field('Name', { value: name, onChange: (e) => setName(e.target.value), placeholder: 'Sarah Jenkins', maxLength: 100 })}
            {field('Company', { value: company, onChange: (e) => setCompany(e.target.value), placeholder: 'Acme Talent Team', maxLength: 120 })}
            <div className="auth-actions">
              <button type="submit" className="btn btn-mail" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
              <button type="button" className="btn btn-ghost" onClick={() => { logout(); onClose(); }} disabled={busy}>
                <LogOut size={15} /> Sign out
              </button>
            </div>
          </form>
        ) : step === 'email' ? (
          <form onSubmit={sendCode} className="auth-form">
            {field('Work email', { type: 'email', required: true, autoComplete: 'email', value: email, onChange: (e) => setEmail(e.target.value), placeholder: 'sarah@company.com', autoFocus: true })}
            <div className="auth-row">
              {field('Name (new accounts)', { value: name, onChange: (e) => setName(e.target.value), placeholder: 'Sarah Jenkins', autoComplete: 'name', maxLength: 100 })}
              {field('Company (new accounts)', { value: company, onChange: (e) => setCompany(e.target.value), placeholder: 'Acme Inc.', autoComplete: 'organization', maxLength: 120 })}
            </div>
            <div className="auth-actions">
              <button type="submit" className="btn btn-mail" disabled={busy || !email.trim() || resendIn > 0}>
                <Mail size={16} /> {busy ? 'Sending…' : resendIn > 0 ? `Wait ${resendIn}s` : 'Email me a code'}
              </button>
              {/* The demo profile can't send email, so don't offer it when sign-in was asked for that */}
              {!authReason && (
                <button type="button" className="btn btn-secondary" onClick={() => run(async () => { await testLogin(); onClose(); })} disabled={busy}>
                  <Sparkles size={15} /> Instant demo
                </button>
              )}
            </div>
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); submitCode(); }} className="auth-form">
            <label className="auth-field">
              <span>6-digit code</span>
              <input
                ref={codeRef}
                className="input auth-code"
                value={code}
                onChange={onCodeChange}
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                placeholder="••••••"
                aria-describedby="auth-code-help"
              />
            </label>
            <div className="auth-actions">
              <button type="submit" className="btn btn-mail" disabled={busy || code.length !== 6}>
                <KeyRound size={16} /> {busy ? 'Verifying…' : 'Sign in'}
              </button>
            </div>
            <div id="auth-code-help" className="auth-links">
              <button type="button" className="link-btn" onClick={() => { setStep('email'); setError(null); }}>
                <ArrowLeft size={12} /> Use a different email
              </button>
              <button type="button" className="link-btn" onClick={sendCode} disabled={busy || resendIn > 0}>
                {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
