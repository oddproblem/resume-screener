import { test } from 'node:test';
import assert from 'node:assert/strict';
import { competitionRanks, positionalRanks } from '../../client/src/utils/ranking.js';

const r = (id, score) => ({ candidate: { _id: id }, result: { score } });

test('ties share a rank and are marked; the next rank skips (1, 2, 2, 4)', () => {
  const ranks = competitionRanks([r('a', 9), r('b', 7), r('c', 7), r('d', 3)]);
  assert.deepEqual([...ranks.entries()].map(([k, v]) => [k, v.rank, v.tied]), [['a', 1, false], ['b', 2, true], ['c', 2, true], ['d', 4, false]]);
});

test('competition ranks do not depend on upload order', () => {
  const xs = [r('a', 7), r('b', 9), r('c', 7)];
  const one = competitionRanks(xs);
  const two = competitionRanks([...xs].reverse());
  for (const id of ['a', 'b', 'c']) assert.deepEqual(one.get(id), two.get(id));
});

test('the old positional ranking let upload order break ties', () => {
  const xs = [r('a', 7), r('c', 7)];
  assert.equal(positionalRanks(xs).get('a').rank, 1);
  assert.equal(positionalRanks([...xs].reverse()).get('a').rank, 2);
});

test('missing scores rank last', () => {
  const ranks = competitionRanks([r('a', null), r('b', 5)]);
  assert.equal(ranks.get('b').rank, 1);
  assert.equal(ranks.get('a').rank, 2);
});
