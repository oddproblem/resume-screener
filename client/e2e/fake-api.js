// A scripted stand-in for the HRez Express API, served inside the browser with
// Playwright's request interception. It records every request so tests can assert
// on exactly what the UI sent. All people in here are fictional.
import { API } from '../playwright.config.js';

const ORIGIN = 'http://localhost:5179';
let seq = 0;
export const oid = () => (0x64000000 + ++seq).toString(16).padStart(24, 'a'); // 24-hex, like a Mongo id

const PEOPLE = {
  priya: { name: 'Priya Raman', email: 'priya.raman@northwind.dev' },
  rahul: { name: 'Rahul Verma', email: 'rahul.verma@contoso.dev' },
};

const verdictFor = (s) => (s >= 8.5 ? 'Strongly Recommended' : s >= 7 ? 'Recommended' : s >= 5 ? 'Maybe' : 'Not Recommended');

export async function installFakeApi(page, opts = {}) {
  const state = {
    user: opts.user ?? null,
    requests: [],              // { method, path, body }
    scores: opts.scores ?? {}, // candidate name -> score
    injectionFor: opts.injectionFor ?? {}, // candidate name -> flagged snippet
    screeningFails: !!opts.screeningFails,
    uploadFails: !!opts.uploadFails,
    lastScreening: null,
    lastMail: null,
    uploaded: [],        // candidates returned by the fake upload endpoint
    osintRuns: 0,
  };
  const cors = {
    'access-control-allow-origin': ORIGIN,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
  };
  const json = (route, body, status = 200) => route.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });

  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const method = req.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const path = new URL(req.url()).pathname;
    let body = null;
    const ctype = req.headers()['content-type'] || '';
    if (ctype.includes('application/json')) body = req.postDataJSON();
    else if (ctype.includes('multipart/form-data')) body = { multipart: req.postData() || '' };
    state.requests.push({ method, path, body });

    // ── auth ─────────────────────────────────────────────
    if (path === '/auth/me') return json(route, { user: state.user });
    if (path === '/auth/otp/request') return json(route, { sent: true, expiresIn: 600, resendIn: 0, devConsole: false });
    if (path === '/auth/otp/verify') {
      if (body?.code !== '123456') return json(route, { error: 'Invalid or expired code' }, 400);
      state.user = { _id: oid(), email: body.email, name: 'Test Recruiter', company: 'Acme', isTest: false };
      return json(route, { user: state.user });
    }
    if (path === '/auth/logout') { state.user = null; return json(route, { message: 'Logged out' }); }

    // ── screening ────────────────────────────────────────
    if (path === '/api/visit') return json(route, { ok: true });
    if (path === '/api/jobs' && method === 'POST') return json(route, { job: { _id: oid(), ...body } });
    if (path === '/api/candidates/upload') {
      if (state.uploadFails) return json(route, { error: 'Database unavailable' }, 503);
      const names = [...(body?.multipart || '').matchAll(/filename="([^"]+)"/g)].map((m) => m[1]);
      return json(route, {
        results: names.map((fileName) => {
          // The fixture file name picks the fictional person: priya_resume.txt -> Priya Raman
          const person = PEOPLE[fileName.split('_')[0]] || { name: 'Unknown Candidate', email: '' };
          const candidate = {
            _id: oid(), fileName, ...person,
            skills: ['React', 'TypeScript', 'Node.js', 'PostgreSQL'], experience: [], education: [],
            summary: 'Fictional candidate for end-to-end tests.',
          };
          state.uploaded.push(candidate);
          return { success: true, fileName, candidate };
        }),
      });
    }
    if (path === '/api/screening/run') {
      state.lastScreening = body;
      if (state.screeningFails) return json(route, { error: 'All LLM providers failed' }, 502);
      const stored = (body.candidateIds || []).map((id) => state.uploaded.find((c) => c._id === id) || { _id: id });
      const inline = (body.candidates || []).map((c) => ({ ...c, clientId: c._id, _id: oid() }));
      return json(route, {
        results: [...stored, ...inline].map((c) => {
          const score = state.scores[c.name] ?? 6;
          const injection = state.injectionFor?.[c.name];
          return {
            candidate: c,
            result: {
              score, verdict: verdictFor(score), strengths: ['Relevant stack'], gaps: ['Fake gap'], justification: `Scripted score ${score}.`,
              ...(injection && { injection: { flagged: true, findings: [{ field: 'resumeText', rule: 'override_instructions', snippet: injection }] } }),
            },
          };
        }),
      });
    }
    if (path === '/api/mail/status') return json(route, { status: {} });
    if (path === '/api/mail/config') {
      return json(route, {
        configured: true, dailyLimit: 50, remainingToday: 50,
        defaults: {
          selected: { subject: 'Next round for {{role}}', body: 'Hi {{name}}, you are through to the next round.' },
          rejected: { subject: 'Your application for {{role}}', body: 'Hi {{name}}, thank you for applying.' },
        },
      });
    }
    if (path === '/api/mail/send') {
      state.lastMail = body;
      const results = [
        ...body.selectedIds.map((id) => ({ candidateId: id, kind: 'selected', status: 'sent' })),
        ...body.rejectedIds.map((id) => ({ candidateId: id, kind: 'rejected', status: 'sent' })),
      ];
      const byId = new Map(state.uploaded.map((c) => [c._id, c]));
      for (const r of results) Object.assign(r, { name: byId.get(r.candidateId)?.name, email: byId.get(r.candidateId)?.email });
      return json(route, { results, summary: { sent: results.length, skipped: 0, failed: 0 } });
    }

    // ── OSINT ────────────────────────────────────────────
    if (path.startsWith('/api/osint/') && method === 'GET') return json(route, { report: null });
    if (path.startsWith('/api/osint/') && method === 'POST') {
      if (body?.consent !== true) return json(route, { error: 'Consent required' }, 400);
      state.osintRuns += 1;
      return json(route, {
        report: {
          checkedAt: new Date().toISOString(), consentAt: new Date().toISOString(),
          ai: { trustLevel: 'high', summary: 'Scripted OSINT summary.', matches: ['GitHub profile matches resume'], redFlags: [], followUps: [] },
          linksFound: 0, links: [], footprint: [],
        },
      });
    }
    if (path === '/api/candidates') return json(route, { candidates: [] });
    return json(route, { error: `fake api: no handler for ${method} ${path}` }, 404);
  });

  // Skip the first-visit tour and the demo hint so they don't cover the page.
  await page.addInitScript(() => {
    localStorage.setItem('hrez_tour_done_v1', '1');
    sessionStorage.setItem('demo_hint_dismissed', '1');
  });
  return state;
}

export const callsTo = (state, path, method = 'POST') => state.requests.filter((r) => r.path === path && r.method === method);
