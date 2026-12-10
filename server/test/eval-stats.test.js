import { test } from 'node:test';
import assert from 'node:assert/strict';
import { krippendorffAlphaInterval, spearman, rank, stdev, percentile, parseCsv } from '../../eval/lib/stats.js';

const close = (a, b, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test('Krippendorff alpha: perfect agreement is 1', () => {
  assert.equal(krippendorffAlphaInterval([[3, 3], [7, 7], [5, 5]]), 1);
});

test('Krippendorff alpha (interval) matches a hand-computed value', () => {
  // units (1,1), (2,3), (3,3): Do = 2/6, De = 58/30 -> alpha = 1 - (1/3)/(29/15) = 0.827586
  close(krippendorffAlphaInterval([[1, 1], [2, 3], [3, 3]]), 1 - (1 / 3) / (58 / 30));
});

test('Krippendorff alpha ignores missing ratings and single-rated units', () => {
  close(krippendorffAlphaInterval([[1, 1, null], [2, 3], [3, 3], [9]]), krippendorffAlphaInterval([[1, 1], [2, 3], [3, 3]]));
});

test('Spearman: identical order 1, reversed -1, ties averaged', () => {
  close(spearman([1, 2, 3, 4], [10, 20, 30, 40]), 1);
  close(spearman([1, 2, 3, 4], [4, 3, 2, 1]), -1);
  assert.deepEqual(rank([1, 2, 2, 3]), [1, 2.5, 2.5, 4]);
  close(spearman([1, 2, 2, 3], [1, 2, 3, 4]), 4.5 / Math.sqrt(4.5 * 5));
});

test('stdev and percentile', () => {
  close(stdev([2, 4, 4, 4, 5, 5, 7, 9]), 2.13809);
  assert.equal(stdev([5]), 0);
  assert.equal(percentile([1, 2, 3, 4, 5], 50), 3);
  close(percentile([10, 20, 30, 40], 95), 38.5);
});

test('parseCsv handles quotes, comments and CRLF', () => {
  const rows = parseCsv('# comment\r\nresume_id,jd_id,rater,score,notes\r\nr1,j1,A,7,"good, strong"\r\nr2,j1,A,,\r\n');
  assert.deepEqual(rows[0], { resume_id: 'r1', jd_id: 'j1', rater: 'A', score: '7', notes: 'good, strong' });
  assert.equal(rows[1].score, '');
});
