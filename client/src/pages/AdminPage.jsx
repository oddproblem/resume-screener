import { useCallback, useEffect, useState } from 'react';
import { Lock, LogOut, RefreshCw, Trash2 } from 'lucide-react';
import api from '../api/client';

const fmt = (d) => (d ? new Date(d).toLocaleString() : '—');

function shortAgent(ua) {
  if (!ua) return '—';
  const browser = (ua.match(/(Edg|OPR|Chrome|Firefox|Safari)\/[\d.]+/) || [])[0] || 'Unknown browser';
  const os = /Windows/.test(ua) ? 'Windows'
    : /Android/.test(ua) ? 'Android'
    : /iPhone|iPad/.test(ua) ? 'iOS'
    : /Mac OS/.test(ua) ? 'macOS'
    : /Linux/.test(ua) ? 'Linux'
    : '';
  return `${browser.replace('Edg', 'Edge').replace('OPR', 'Opera')}${os ? ' · ' + os : ''}`;
}

const cell = { padding: '10px 12px', borderBottom: '1px solid var(--border)', fontSize: 13, color: 'var(--black)', textAlign: 'left', verticalAlign: 'top' };
const head = { ...cell, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--gray-500)' };
const panel = { background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: 20, padding: 24 };

function Stat({ label, value }) {
  return (
    <div style={{ ...panel, padding: 18 }}>
      <div style={{ fontSize: 12, color: 'var(--gray-500)', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--black)', marginTop: 4 }}>{value ?? 0}</div>
    </div>
  );
}

export default function AdminPage() {
  const [status, setStatus] = useState('checking'); // checking | locked | open | unconfigured
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState(null);

  const loadStats = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const { data: stats } = await api.get('/api/admin/stats');
      setData(stats);
      setStatus('open');
    } catch (err) {
      if (err.response?.status === 401) setStatus('locked');
      else setError(err.response?.data?.error || err.message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    api.get('/api/admin/me')
      .then(({ data: me }) => {
        if (!me.configured) setStatus('unconfigured');
        else if (me.isAdmin) loadStats();
        else setStatus('locked');
      })
      .catch((err) => {
        setStatus('locked');
        setError(err.response?.data?.error || 'Could not reach the server.');
      });
  }, [loadStats]);

  const login = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post('/api/admin/login', { password });
      setPassword('');
      await loadStats();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
      setBusy(false);
    }
  };

  const logout = async () => {
    await api.post('/api/admin/logout').catch(() => {});
    setData(null);
    setStatus('locked');
  };

  const purgeVisitor = async (id) => {
    if (!window.confirm('Delete all candidates, jobs and screening results stored by this visitor?')) return;
    try {
      await api.delete(`/api/admin/visitors/${id}/data`);
      await loadStats();
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    }
  };

  if (status === 'checking') {
    return (
      <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div className="spinner" style={{ width: 32, height: 32 }} />
      </div>
    );
  }

  if (status !== 'open') {
    return (
      <div style={{ paddingTop: 160, paddingBottom: 100 }}>
        <form onSubmit={login} style={{ ...panel, maxWidth: 420, margin: '0 auto', padding: 32, textAlign: 'center' }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--card-subtle-bg)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto', color: 'var(--black)' }}>
            <Lock size={24} />
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 18px 0', color: 'var(--black)' }}>Admin</h2>
          {status === 'unconfigured' ? (
            <p style={{ color: 'var(--gray-500)', fontSize: 14 }}>The admin panel is disabled. Set ADMIN_PASSWORD on the server.</p>
          ) : (
            <>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                autoFocus
                autoComplete="current-password"
                style={{ width: '100%', padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card-subtle-bg)', color: 'var(--black)', fontSize: 15, marginBottom: 14, boxSizing: 'border-box' }}
              />
              <button type="submit" className="btn btn-primary" disabled={busy || !password} style={{ width: '100%', justifyContent: 'center' }}>
                {busy ? 'Checking…' : 'Unlock'}
              </button>
            </>
          )}
          {error && <p style={{ color: '#ef4444', fontSize: 13, marginTop: 14 }}>{error}</p>}
        </form>
      </div>
    );
  }

  const s = data?.summary || {};

  return (
    <div style={{ paddingTop: 120, paddingBottom: 100 }}>
      <div className="container">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
          <h1 className="section-heading" style={{ margin: 0 }}>Site visitors</h1>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn-secondary btn-sm" onClick={loadStats} disabled={busy}>
              <RefreshCw size={14} /> {busy ? 'Loading…' : 'Refresh'}
            </button>
            <button className="btn btn-ghost btn-sm" onClick={logout}>
              <LogOut size={14} /> Lock
            </button>
          </div>
        </div>

        {error && <p style={{ color: '#ef4444', fontSize: 13 }}>{error}</p>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 14, marginBottom: 28 }}>
          <Stat label="Total visitors" value={s.totalVisitors} />
          <Stat label="Active last 24h" value={s.active24h} />
          <Stat label="Active last 7 days" value={s.active7d} />
          <Stat label="Page views" value={s.pageViews} />
          <Stat label="Files uploaded" value={s.uploads} />
          <Stat label="Screening runs" value={s.screenings} />
          <Stat label="Candidates in DB" value={s.candidates} />
          <Stat label="Jobs in DB" value={s.jobs} />
        </div>

        <div style={{ ...panel, marginBottom: 28, overflowX: 'auto' }}>
          <h3 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 12px 0', color: 'var(--black)' }}>
            Visitors (most recent first, {data?.visitors?.length || 0} shown)
          </h3>
          {data?.visitors?.length ? (
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 900 }}>
              <thead>
                <tr>
                  <th style={head}>Last seen</th>
                  <th style={head}>First seen</th>
                  <th style={head}>IP</th>
                  <th style={head}>Browser</th>
                  <th style={head}>Views</th>
                  <th style={head}>Requests</th>
                  <th style={head}>Uploads</th>
                  <th style={head}>Screenings</th>
                  <th style={head}>Last page</th>
                  <th style={head}></th>
                </tr>
              </thead>
              <tbody>
                {data.visitors.map((v) => (
                  <tr key={v._id}>
                    <td style={cell}>{fmt(v.lastSeen)}</td>
                    <td style={cell}>{fmt(v.firstSeen)}</td>
                    <td style={{ ...cell, fontFamily: 'monospace' }}>{v.ip || '—'}</td>
                    <td style={cell} title={v.userAgent || ''}>{shortAgent(v.userAgent)}</td>
                    <td style={cell}>{v.pageViews || 0}</td>
                    <td style={cell}>{v.requestCount || 0}</td>
                    <td style={cell}>{v.uploads || 0}</td>
                    <td style={cell}>{v.screenings || 0}</td>
                    <td style={cell}>{v.lastPath || '—'}</td>
                    <td style={cell}>
                      {v.dataPurgedAt ? (
                        <span style={{ fontSize: 12, color: 'var(--gray-500)' }}>data deleted</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => purgeVisitor(v._id)}
                          title="Delete this visitor's stored data"
                          style={{ background: 'transparent', border: 'none', color: 'var(--gray-500)', cursor: 'pointer', padding: 4 }}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p style={{ color: 'var(--gray-500)', fontSize: 14 }}>Nobody has visited yet.</p>
          )}
        </div>

        <div style={{ ...panel, overflowX: 'auto' }}>
          <h3 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 12px 0', color: 'var(--black)' }}>
            Recent page views (kept 90 days)
          </h3>
          {data?.recentVisits?.length ? (
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 700 }}>
              <thead>
                <tr>
                  <th style={head}>Time</th>
                  <th style={head}>Page</th>
                  <th style={head}>IP</th>
                  <th style={head}>Browser</th>
                  <th style={head}>Came from</th>
                </tr>
              </thead>
              <tbody>
                {data.recentVisits.map((v) => (
                  <tr key={v._id}>
                    <td style={cell}>{fmt(v.at)}</td>
                    <td style={cell}>{v.path}</td>
                    <td style={{ ...cell, fontFamily: 'monospace' }}>{v.ip || '—'}</td>
                    <td style={cell} title={v.userAgent || ''}>{shortAgent(v.userAgent)}</td>
                    <td style={{ ...cell, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.referrer || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p style={{ color: 'var(--gray-500)', fontSize: 14 }}>No page views recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
