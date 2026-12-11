/**
 * Ranking for the shortlist.
 *
 * Every candidate is scored in its own AI call, so upload order cannot change a score. It
 * used to change the *rank*, though: results were numbered 1..n after a stable sort, so of
 * two candidates with the same score, whoever was uploaded first was shown as ranked higher.
 * Standard competition ranking fixes that: equal scores share a rank (1, 2, 2, 4) and the
 * card says the candidate is tied, so the display no longer implies an order the scores don't
 * support. (Eval: eval/order_test.js.)
 */

const keyOf = (r) => String(r?.candidate?._id ?? r?.candidate?.fileName ?? '');
const scoreOf = (r) => (typeof r?.result?.score === 'number' ? r.result.score : -Infinity);

/** Map candidate key -> { rank, tied } over the full result list (any order). */
export function competitionRanks(results = []) {
  const scores = results.map(scoreOf);
  const out = new Map();
  for (const r of results) {
    const s = scoreOf(r);
    const higher = scores.filter((x) => x > s).length;
    const same = scores.filter((x) => x === s).length;
    out.set(keyOf(r), { rank: higher + 1, tied: same > 1 });
  }
  return out;
}

/** The old behaviour, kept for the evaluation: position after a stable sort by score. */
export function positionalRanks(resultsInUploadOrder = []) {
  const sorted = [...resultsInUploadOrder].sort((a, b) => scoreOf(b) - scoreOf(a));
  return new Map(sorted.map((r, i) => [keyOf(r), { rank: i + 1, tied: false }]));
}

export const rankKey = keyOf;
