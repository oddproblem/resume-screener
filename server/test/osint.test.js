import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.OPENROUTER_API_KEY = 'test-key';
const { isPrivateIp, safeFetch, extractLinks } = await import('../services/osint.js');

afterEach(() => mock.restoreAll());

test('private, loopback, link-local and reserved IPv4 are blocked', () => {
  for (const ip of ['127.0.0.1', '10.0.0.5', '172.16.3.4', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '198.18.0.1']) {
    assert.equal(isPrivateIp(ip), true, ip);
  }
});

test('public IPv4 is allowed', () => {
  for (const ip of ['8.8.8.8', '1.1.1.1', '140.82.112.3']) assert.equal(isPrivateIp(ip), false, ip);
});

test('IPv6 loopback, unique-local, link-local and multicast are blocked', () => {
  for (const ip of ['::1', '::', 'fd00::1', 'fc00::abcd', 'fe80::1', 'febf::1', 'ff02::1']) assert.equal(isPrivateIp(ip), true, ip);
  assert.equal(isPrivateIp('2606:4700:4700::1111'), false);
});

test('IPv4-mapped IPv6 is blocked in dotted and hex form (URL parser rewrites to hex)', () => {
  assert.equal(new URL('http://[::ffff:127.0.0.1]/').hostname, '[::ffff:7f00:1]');
  for (const ip of ['::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:a9fe:a9fe', '64:ff9b::a9fe:a9fe']) {
    assert.equal(isPrivateIp(ip), true, ip);
  }
  assert.equal(isPrivateIp('::ffff:808:808'), false); // 8.8.8.8
});

test('safeFetch refuses private targets before any request is made', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async () => { throw new Error('should not be called'); });
  for (const url of [
    'http://127.0.0.1/admin',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[fd00::1]/',
    'http://localhost:8080/',
    'http://db.internal/',
    'http://2130706433/', // 127.0.0.1 as a decimal integer
  ]) {
    await assert.rejects(safeFetch(url), /Blocked/, url);
  }
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('safeFetch refuses non-http protocols', async () => {
  for (const url of ['file:///etc/passwd', 'ftp://8.8.8.8/x', 'gopher://8.8.8.8/']) {
    await assert.rejects(safeFetch(url), /Unsupported protocol/, url);
  }
});

test('safeFetch re-checks every redirect hop and blocks a redirect to a private address', async () => {
  const fetchMock = mock.method(globalThis, 'fetch', async () => ({
    status: 302,
    headers: new Headers({ location: 'http://169.254.169.254/latest/meta-data/' }),
  }));
  await assert.rejects(safeFetch('http://8.8.8.8/'), /Blocked/);
  assert.equal(fetchMock.mock.callCount(), 1); // the metadata endpoint was never requested
});

test('safeFetch stops after too many redirects', async () => {
  mock.method(globalThis, 'fetch', async () => ({ status: 301, headers: new Headers({ location: 'http://8.8.4.4/next' }) }));
  await assert.rejects(safeFetch('http://8.8.8.8/'), /Too many redirects/);
});

test('safeFetch returns the final response for a public chain', async () => {
  let n = 0;
  mock.method(globalThis, 'fetch', async () => (++n === 1
    ? { status: 301, headers: new Headers({ location: 'http://8.8.4.4/final' }) }
    : { status: 200, headers: new Headers() }));
  const { res, finalUrl } = await safeFetch('http://8.8.8.8/');
  assert.equal(res.status, 200);
  assert.equal(finalUrl, 'http://8.8.4.4/final');
});

test('extractLinks finds profile links but ignores tech words and email domains', () => {
  const links = extractLinks('Contact: dev@gmail.com | github.com/someone | Node.js, React.js | https://example.org/portfolio');
  assert.ok(links.some((l) => l.includes('github.com/someone')));
  assert.ok(links.some((l) => l.includes('example.org/portfolio')));
  assert.ok(!links.some((l) => /gmail\.com|node\.js|react\.js/i.test(l)));
});
