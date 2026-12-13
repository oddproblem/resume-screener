/**
 * OSINT background check built only from public sources:
 *   1. Links found in the resume (do they resolve?) + public GitHub profile/repo stats
 *   2. Email validity (syntax, MX records, disposable provider, Gravatar)
 *   3. Username footprint across developer sites (handle exists ≠ same person)
 *   4. LLM consistency summary comparing the resume with what was found
 *
 * Resume links are attacker-controlled, so every fetch of one goes through safeFetch(),
 * which refuses private/loopback/link-local addresses and re-checks every redirect hop.
 */
import dns from 'dns/promises';
import net from 'net';
import crypto from 'crypto';
import { runWithLLMPool } from './llmPool.js';
import { dateContext } from './dateContext.js';

const UA = 'HRez-BackgroundCheck/1.0 (+public OSINT)';
const TIMEOUT_MS = 7000;
const MAX_LINKS = 8;

// ─── Network helpers ─────────────────────────────────────────────────────────

/** IPv4 tail of an IPv6 address, in either dotted ("::ffff:127.0.0.1") or hex ("::ffff:7f00:1") form. */
function embeddedIPv4(tail) {
  if (net.isIPv4(tail)) return tail;
  const m = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (!m) return null;
  const hi = parseInt(m[1], 16);
  const lo = parseInt(m[2], 16);
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
}

export function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b, c] = ip.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (!net.isIPv6(v6)) return true; // not an IP we understand: refuse
  // IPv4-mapped (::ffff:a.b.c.d), IPv4-compatible (::a.b.c.d) and NAT64 (64:ff9b::a.b.c.d) addresses.
  // Node's URL parser rewrites [::ffff:127.0.0.1] to [::ffff:7f00:1], so the hex form must be handled too.
  for (const prefix of ['::ffff:', '64:ff9b::', '::']) {
    if (v6.startsWith(prefix) && v6 !== '::' && v6 !== '::1') {
      const v4 = embeddedIPv4(v6.slice(prefix.length));
      if (v4) return isPrivateIp(v4);
    }
  }
  return (
    v6 === '::' || v6 === '::1' ||
    /^f[cd]/.test(v6) ||            // unique local fc00::/7
    /^fe[89ab]/.test(v6) ||         // link-local fe80::/10
    /^fe[c-f]/.test(v6) ||          // deprecated site-local fec0::/10
    v6.startsWith('ff') ||          // multicast
    v6.startsWith('2001:db8')       // documentation
  );
}

export async function assertPublicHost(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) {
    throw new Error('Blocked host');
  }
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true });
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new Error('Blocked private address');
}

/** Fetch an untrusted URL: http(s) only, public IPs only, manual redirects (max 4), short timeout. */
export async function safeFetch(rawUrl, { method = 'GET' } = {}) {
  let url = new URL(rawUrl);
  for (let hop = 0; hop < 5; hop++) {
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Unsupported protocol');
    await assertPublicHost(url.hostname);
    const res = await fetch(url, {
      method,
      redirect: 'manual',
      headers: { 'User-Agent': UA, Accept: 'text/html,application/json;q=0.9,*/*;q=0.5' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      url = new URL(location, url);
      continue;
    }
    return { res, finalUrl: url.toString() };
  }
  throw new Error('Too many redirects');
}

/** Fetch from a fixed, trusted API host (no SSRF concern). */
async function apiFetch(url, init = {}) {
  return fetch(url, {
    ...init,
    headers: { 'User-Agent': UA, Accept: 'application/json', ...(init.headers || {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

// ─── 1. Resume links + GitHub ────────────────────────────────────────────────

const PLATFORMS = [
  { name: 'GitHub', re: /github\.com\/([A-Za-z0-9-]{1,39})(?![A-Za-z0-9-])/i, reserved: ['orgs', 'features', 'about', 'pricing', 'topics', 'collections', 'sponsors', 'settings', 'login', 'join'] },
  { name: 'LinkedIn', re: /linkedin\.com\/in\/([A-Za-z0-9\-_%]{2,100})/i },
  { name: 'GitLab', re: /gitlab\.com\/([A-Za-z0-9_.-]{2,60})/i },
  { name: 'LeetCode', re: /leetcode\.com\/(?:u\/)?([A-Za-z0-9_-]{2,40})/i },
  { name: 'Kaggle', re: /kaggle\.com\/([A-Za-z0-9_-]{2,40})/i },
  { name: 'Stack Overflow', re: /stackoverflow\.com\/users\/(\d+)/i },
  { name: 'Medium', re: /medium\.com\/@([A-Za-z0-9_.-]{2,40})/i },
  { name: 'Twitter / X', re: /(?:twitter|x)\.com\/([A-Za-z0-9_]{2,15})(?![A-Za-z0-9_])/i },
  { name: 'Dev.to', re: /dev\.to\/([A-Za-z0-9_]{2,40})/i },
  { name: 'Behance', re: /behance\.net\/([A-Za-z0-9_-]{2,40})/i },
  { name: 'Dribbble', re: /dribbble\.com\/([A-Za-z0-9_-]{2,40})/i },
];

// Sites that block automated requests: a 403/999 does not mean the profile is missing
const BOT_WALLED = /linkedin\.com|twitter\.com|x\.com|medium\.com|kaggle\.com|leetcode\.com/i;

const CODE_EXTS = new Set(['js', 'ts', 'jsx', 'tsx', 'py', 'rb', 'java', 'sh', 'md', 'json', 'css', 'html', 'txt', 'pdf', 'net', 'yml', 'yaml', 'exe', 'zip']);

export function extractLinks(text) {
  const source = String(text || '');
  const found = new Map();
  const urlRe = /\b((?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.[a-z]{2,24}(?::\d{2,5})?(?:\/[^\s<>"'(),|]*)?)/gi;
  let m;
  while ((m = urlRe.exec(source)) !== null) {
    let raw = m[1].replace(/[.,;:)\]]+$/, '');
    // Skip email domains ("john@gmail.com" → "gmail.com")
    if (source[m.index - 1] === '@') continue;
    const hasScheme = /^https?:\/\//i.test(raw);
    const known = PLATFORMS.some((p) => p.re.test(raw));
    // Bare domains are only kept when they have a path or are a known platform (avoids "Node.js", "B.Tech")
    if (!hasScheme && !known && !raw.includes('/')) continue;
    // "React.js/Node.js", "config.json/..." look like domains but are tech words / file names
    if (!hasScheme && !known && CODE_EXTS.has(raw.split('/')[0].split('.').pop().toLowerCase())) continue;
    if (!hasScheme) raw = `https://${raw}`;
    try {
      const u = new URL(raw);
      if (!/\.[a-z]{2,24}$/i.test(u.hostname)) continue;
      const key = (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '')).toLowerCase();
      if (!found.has(key)) found.set(key, u.toString());
    } catch { /* not a URL */ }
  }
  return [...found.values()].slice(0, 20);
}

function classify(url) {
  for (const p of PLATFORMS) {
    const m = url.match(p.re);
    if (m && !(p.reserved || []).includes(m[1].toLowerCase())) return { platform: p.name, handle: decodeURIComponent(m[1]) };
  }
  return { platform: 'Website', handle: null };
}

async function checkLink(url) {
  const meta = classify(url);
  try {
    let { res, finalUrl } = await safeFetch(url, { method: 'HEAD' });
    if (res.status === 405 || res.status === 403 || res.status === 501) ({ res, finalUrl } = await safeFetch(url));
    const ok = res.status >= 200 && res.status < 300;
    let status = ok ? 'live' : res.status === 404 || res.status === 410 ? 'dead' : 'unverifiable';
    if (!ok && BOT_WALLED.test(url) && status !== 'dead') status = 'unverifiable';
    return { url, ...meta, status, httpStatus: res.status, finalUrl: finalUrl !== url ? finalUrl : undefined };
  } catch (err) {
    return { url, ...meta, status: /Blocked/.test(err.message) ? 'blocked' : 'unreachable', note: err.message };
  }
}

async function githubProfile(username) {
  const headers = process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {};
  const userRes = await apiFetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers });
  if (userRes.status === 404) return { username, found: false };
  if (!userRes.ok) {
    return { username, found: null, note: userRes.status === 403 ? 'GitHub API rate limit hit (add GITHUB_TOKEN to raise it)' : `GitHub API error ${userRes.status}` };
  }
  const u = await userRes.json();
  const reposRes = await apiFetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?per_page=100&sort=pushed`, { headers });
  const repos = reposRes.ok ? await reposRes.json() : [];

  const own = repos.filter((r) => !r.fork);
  const langCount = {};
  for (const r of own) if (r.language) langCount[r.language] = (langCount[r.language] || 0) + 1;
  const topLanguages = Object.entries(langCount).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([language, repos]) => ({ language, repos }));
  const lastPush = repos.map((r) => r.pushed_at).filter(Boolean).sort().pop() || null;
  const ageYears = u.created_at ? (Date.now() - new Date(u.created_at)) / (365.25 * 24 * 3600 * 1000) : null;

  return {
    username: u.login,
    found: true,
    url: u.html_url,
    name: u.name,
    bio: u.bio,
    company: u.company,
    location: u.location,
    blog: u.blog || null,
    publicRepos: u.public_repos,
    ownRepos: own.length,
    forkedRepos: repos.length - own.length,
    followers: u.followers,
    totalStars: own.reduce((s, r) => s + (r.stargazers_count || 0), 0),
    accountCreated: u.created_at,
    accountAgeYears: ageYears !== null ? Math.round(ageYears * 10) / 10 : null,
    lastPush,
    topLanguages,
    topRepos: own
      .sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0))
      .slice(0, 5)
      .map((r) => ({ name: r.name, url: r.html_url, stars: r.stargazers_count, language: r.language, description: r.description })),
  };
}

// ─── 2. Email validity ───────────────────────────────────────────────────────

const DISPOSABLE = new Set([
  'mailinator.com', '10minutemail.com', 'guerrillamail.com', 'guerrillamail.net', 'tempmail.com', 'temp-mail.org',
  'yopmail.com', 'trashmail.com', 'getnada.com', 'dispostable.com', 'maildrop.cc', 'sharklasers.com', 'throwawaymail.com',
  'fakeinbox.com', 'mintemail.com', 'mohmal.com', 'emailondeck.com', 'tempail.com', 'moakt.com', 'burnermail.io',
  'mailnesia.com', 'spamgourmet.com', 'mytemp.email', 'tempmailo.com', 'tempr.email', 'discard.email', 'inboxkitten.com',
]);
const FREE_PROVIDERS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com',
  'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'zoho.com', 'gmx.com', 'yandex.com', 'rediffmail.com',
]);

async function checkEmail(email) {
  if (!email) return { email: null, verdict: 'missing' };
  const addr = String(email).trim().toLowerCase();
  const syntaxValid = /^[^\s@]+@[^\s@]+\.[a-z]{2,24}$/i.test(addr);
  if (!syntaxValid) return { email: addr, syntaxValid, verdict: 'invalid' };
  const domain = addr.split('@')[1];

  let mx = [];
  let mxError = null;
  try {
    mx = (await dns.resolveMx(domain)).sort((a, b) => a.priority - b.priority).map((r) => r.exchange);
  } catch (err) {
    mxError = err.code || err.message;
  }

  let gravatar = null;
  try {
    const hash = crypto.createHash('md5').update(addr).digest('hex');
    const r = await apiFetch(`https://www.gravatar.com/avatar/${hash}?d=404&s=80`, { method: 'HEAD' });
    gravatar = r.status === 200 ? { found: true, url: `https://www.gravatar.com/avatar/${hash}?s=160` } : { found: false };
  } catch {
    gravatar = { found: null };
  }

  const disposable = DISPOSABLE.has(domain);
  const freeProvider = FREE_PROVIDERS.has(domain);
  const reserved = /\.(example|test|invalid|localhost)$/.test(domain) || ['example.com', 'example.org', 'example.net'].includes(domain);
  const verdict = reserved ? 'placeholder' : disposable ? 'disposable' : mx.length ? 'deliverable-domain' : 'no-mail-server';

  return { email: addr, domain, syntaxValid, mxRecords: mx.slice(0, 3), mxError, disposable, freeProvider, gravatar, verdict };
}

// ─── 3. Username footprint ───────────────────────────────────────────────────

const json = async (r) => (r.ok ? r.json() : null);
const FOOTPRINT_SITES = [
  { site: 'GitHub', url: (h) => `https://github.com/${h}`, check: async (h) => (await apiFetch(`https://api.github.com/users/${h}`, { headers: process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {} })).status },
  { site: 'GitLab', url: (h) => `https://gitlab.com/${h}`, check: async (h) => ((await json(await apiFetch(`https://gitlab.com/api/v4/users?username=${h}`))) || []).length ? 200 : 404 },
  { site: 'Dev.to', url: (h) => `https://dev.to/${h}`, check: async (h) => (await apiFetch(`https://dev.to/api/users/by_username?url=${h}`)).status },
  { site: 'Hacker News', url: (h) => `https://news.ycombinator.com/user?id=${h}`, check: async (h) => ((await json(await apiFetch(`https://hacker-news.firebaseio.com/v0/user/${h}.json`))) ? 200 : 404) },
  { site: 'Codeforces', url: (h) => `https://codeforces.com/profile/${h}`, check: async (h) => ((await (await apiFetch(`https://codeforces.com/api/user.info?handles=${h}`)).json())?.status === 'OK' ? 200 : 404) },
  {
    site: 'npm',
    url: (h) => `https://www.npmjs.com/~${h}`,
    // The search is fuzzy, so require an exact maintainer username match
    check: async (h) => {
      const data = await json(await apiFetch(`https://registry.npmjs.org/-/v1/search?text=maintainer:${h}&size=5`));
      const want = decodeURIComponent(h).toLowerCase();
      const hit = (data?.objects || []).some((o) => (o.package?.maintainers || []).some((m) => m.username?.toLowerCase() === want));
      return hit ? 200 : 404;
    },
  },
  { site: 'Docker Hub', url: (h) => `https://hub.docker.com/u/${h}`, check: async (h) => (await apiFetch(`https://hub.docker.com/v2/users/${h}/`)).status },
  {
    site: 'LeetCode',
    url: (h) => `https://leetcode.com/u/${h}/`,
    check: async (h) => {
      const r = await apiFetch('https://leetcode.com/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Referer: 'https://leetcode.com' },
        body: JSON.stringify({ query: 'query($u:String!){matchedUser(username:$u){username}}', variables: { u: h } }),
      });
      if (!r.ok) return r.status;
      return (await r.json())?.data?.matchedUser ? 200 : 404;
    },
  },
];

async function usernameFootprint(handles) {
  const out = [];
  for (const handle of handles) {
    const checks = await Promise.all(
      FOOTPRINT_SITES.map(async (s) => {
        try {
          const status = await s.check(encodeURIComponent(handle));
          return { site: s.site, url: s.url(handle), status: status === 200 ? 'found' : status === 404 ? 'not-found' : 'unknown' };
        } catch {
          return { site: s.site, url: s.url(handle), status: 'unknown' };
        }
      })
    );
    out.push({ handle, sites: checks });
  }
  return out;
}

// ─── 4. AI consistency summary ───────────────────────────────────────────────

function parseJSON(raw) {
  const cleaned = String(raw).replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]);
    throw new Error('LLM returned non-JSON');
  }
}

/** Prompt for the AI consistency summary. Exported for tests; `now` is injectable. */
export function buildConsistencyPrompt(candidate, findings, now = new Date()) {
  return `You are a careful, fair HR background-check analyst. Compare the candidate's resume claims with public OSINT findings.

${dateContext(now)}

Rules:
- Only flag concrete contradictions or risks supported by the data (e.g. resume claims 5 years of Python but GitHub shows none and account is 3 months old; the GitHub profile's real name differs from the candidate's; a resume link returns "dead"; disposable email).
- These are NOT red flags: a free email provider (gmail, proton, etc.), links with status "unverifiable" (site blocks bots, e.g. LinkedIn) or "unreachable" (timeout), and missing online presence. Many strong engineers have private work.
- A matching username on another site may belong to a different person; never treat it as proof.
- "matches" must cite facts that actually appear in the OSINT findings. Do not infer things the data doesn't show.
- Dates: compare every resume date with today's date above. Do not flag a date as future or inconsistent unless it is after today.
- Never comment on protected characteristics (age, gender, religion, ethnicity, health, etc.).
- Be concise and neutral.

Resume profile:
${JSON.stringify({ name: candidate.name, email: candidate.email, skills: candidate.skills, experience: candidate.experience, education: candidate.education, summary: candidate.summary }).slice(0, 5000)}

OSINT findings:
${JSON.stringify(findings).slice(0, 7000)}

Return ONLY JSON:
{
  "trustLevel": "<one of: High | Medium | Low | Insufficient data>",
  "summary": "2-3 sentence neutral overview",
  "matches": ["claim that the public data supports", "..."],
  "redFlags": ["specific, evidence-backed concern", "..."],
  "followUps": ["question the recruiter could ask the candidate to clarify", "..."]
}`;
}

async function aiConsistency(candidate, findings) {
  const parsed = parseJSON(await runWithLLMPool(buildConsistencyPrompt(candidate, findings)));
  const arr = (v) => (Array.isArray(v) ? v.map(String).slice(0, 6) : []);
  return {
    trustLevel: ['High', 'Medium', 'Low', 'Insufficient data'].includes(parsed.trustLevel) ? parsed.trustLevel : 'Insufficient data',
    summary: String(parsed.summary || '').slice(0, 800),
    matches: arr(parsed.matches),
    redFlags: arr(parsed.redFlags),
    followUps: arr(parsed.followUps),
  };
}

// ─── Orchestrator ────────────────────────────────────────────────────────────

const settled = (p) => p.then((value) => ({ ok: true, value }), (err) => ({ ok: false, error: err.message }));

/**
 * @param {{ name, email, skills, experience, education, summary, rawText }} candidate
 */
export async function runBackgroundCheck(candidate) {
  const links = extractLinks(`${candidate.rawText || ''}\n${candidate.summary || ''}`);
  const classified = links.map((url) => ({ url, ...classify(url) }));
  const githubHandle = classified.find((l) => l.platform === 'GitHub')?.handle || null;

  const [linkRes, ghRes, emailRes] = await Promise.all([
    settled(Promise.all(links.slice(0, MAX_LINKS).map(checkLink))),
    githubHandle ? settled(githubProfile(githubHandle)) : Promise.resolve({ ok: true, value: null }),
    settled(checkEmail(candidate.email)),
  ]);

  // Handles to probe: from profile URLs in the resume (deduped, max 3)
  const handles = [
    ...new Set(
      classified
        .filter((l) => l.handle && ['GitHub', 'GitLab', 'LeetCode', 'Dev.to', 'Kaggle', 'Medium', 'Twitter / X'].includes(l.platform))
        .map((l) => l.handle.toLowerCase())
        .filter((h) => /^[a-z0-9_.-]{2,39}$/.test(h))
    ),
  ].slice(0, 3);
  const footRes = handles.length ? await settled(usernameFootprint(handles)) : { ok: true, value: [] };

  const findings = {
    links: linkRes.ok ? linkRes.value : [],
    github: ghRes.ok ? ghRes.value : { found: null, note: ghRes.error },
    email: emailRes.ok ? emailRes.value : { verdict: 'error', note: emailRes.error },
    footprint: footRes.ok ? footRes.value : [],
  };

  const aiRes = await settled(aiConsistency(candidate, findings));

  return {
    checkedAt: new Date().toISOString(),
    linksFound: links.length,
    ...findings,
    ai: aiRes.ok ? aiRes.value : { trustLevel: 'Insufficient data', summary: `AI summary unavailable (${aiRes.error}).`, matches: [], redFlags: [], followUps: [] },
  };
}
