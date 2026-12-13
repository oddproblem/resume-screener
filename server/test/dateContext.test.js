import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dateContext, formatToday } from '../services/dateContext.js';
import { buildConsistencyPrompt } from '../services/osint.js';
import { buildScoringPrompt } from '../services/scorer.js';

const NOW = new Date('2026-12-13T09:30:00Z');

test('formatToday gives the UTC calendar date in words', () => {
  assert.equal(formatToday(NOW), '13 December 2026');
  assert.equal(formatToday(new Date('2027-01-01T00:00:00Z')), '1 January 2027');
});

test('date context states today and that earlier dates are past', () => {
  const c = dateContext(NOW);
  assert.match(c, /Today's date is 13 December 2026 \(2026-12-13\)/);
  assert.match(c, /on or before today is in the past/);
  assert.match(c, /"Present".*means up to today/);
});

test('the OSINT summary prompt carries today\'s date and the no-false-future rule', () => {
  // The bug: "Co-Founder, Jul 2025 - Oct 2026" was flagged as a future date in Dec 2026
  const p = buildConsistencyPrompt({ name: 'A', experience: [{ role: 'Co-Founder', duration: 'Jul 2025 - Oct 2026' }] }, {}, NOW);
  assert.match(p, /Today's date is 13 December 2026/);
  assert.match(p, /Do not flag a date as future or inconsistent unless it is after today/);
  assert.ok(p.indexOf("Today's date") < p.indexOf('Resume profile:'), 'date comes before the data');
});

test('both scoring prompts carry today\'s date for years-of-experience checks', () => {
  for (const hardened of [true, false]) {
    assert.match(buildScoringPrompt('JD', { name: 'A' }, { hardened, now: NOW }), /Today's date is 13 December 2026/);
  }
});

test('the date is read at call time, not fixed at import', () => {
  const p = buildScoringPrompt('JD', { name: 'A' });
  assert.match(p, new RegExp(`Today's date is ${formatToday(new Date())}`));
});
