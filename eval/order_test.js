#!/usr/bin/env node
/**
 * Upload-order test: does the order resumes are uploaded in change who ranks higher?
 *
 *   node eval/order_test.js [--orders 3] [--shuffles 50] [--model <id>] [--concurrency 4] [--seed 11] [--out ...] [--dry]
 *
 * Part A (scores): every resume in eval/fixtures/resumes.json is scored against every JD,
 *   once per upload order (--orders shuffled orders, requests sent in that order). Each
 *   candidate is scored in its own call, so order should only show up as rerun noise.
 * Part B (ranks): using those scores, the batch is "uploaded" in --shuffles random orders and
 *   ranked two ways: the old positional ranking (stable sort, so ties keep upload order) and
 *   the competition ranking now used by the app (ties share a rank). Reported: how often a
 *   candidate's displayed rank depends on upload order under each method.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv, parseArgs, readJson, stamp, makeScorer, ROOT } from './lib/runner.js';
import { mean, stdev, fmt, pool } from './lib/stats.js';
import { rng } from './lib/perturb.js';
import { competitionRanks, positionalRanks } from '../client/src/utils/ranking.js';

loadEnv();
const args = parseArgs(process.argv.slice(2), { orders: '3', shuffles: '50', concurrency: '4', seed: '11', out: `eval/reports/order-${stamp()}.md`, dry: false });
const orders = Math.max(1, parseInt(args.orders, 10));
const shuffles = Math.max(2, parseInt(args.shuffles, 10));
const dry = Boolean(args.dry);
const { scoreOnce, MODEL_CHAIN } = await makeScorer({ dry });
const model = dry ? 'offline-keyword-scorer (dry run)' : (args.model || MODEL_CHAIN[0]);
if (!dry && !process.env.OPENROUTER_API_KEY) {
  console.error('OPENROUTER_API_KEY is not set (server/.env). Use --dry to test the pipeline without an API key.');
  process.exit(1);
}

const resumes = readJson('eval/fixtures/resumes.json').resumes;
const jds = readJson('eval/fixtures/jds.json').jds;
const rand = rng(parseInt(args.seed, 10));
const shuffle = (xs) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ── Part A: score each batch in several upload orders ────────────────────────
const records = [];
console.log(`Order test: ${jds.length} JDs x ${resumes.length} resumes x ${orders} orders with ${model}${dry ? ' [dry run]' : ''}...`);
for (const jd of jds) {
  for (let o = 0; o < orders; o++) {
    const batch = shuffle(resumes);
    const rs = await pool(batch, parseInt(args.concurrency, 10) || 4, async (r, i) => {
      const { id, ...profile } = r;
      const s = await scoreOnce(model, jd.description, profile);
      return { jd: jd.id, order: o, position: i, resume: id, ...s };
    });
    records.push(...rs);
  }
}
const outPath = path.resolve(ROOT, args.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath.replace(/\.md$/, '.raw.jsonl'), records.map((x) => JSON.stringify(x)).join('\n') + '\n');

// Does a candidate's score depend on its upload position? Compare spread across orders with
// the correlation between position and score.
const perCand = [];
for (const jd of jds) for (const r of resumes) {
  const xs = records.filter((x) => x.jd === jd.id && x.resume === r.id && x.score !== null);
  perCand.push({ sd: stdev(xs.map((x) => x.score)), pos: xs.map((x) => x.position), sc: xs.map((x) => x.score) });
}
const posFirst = records.filter((x) => x.position === 0 && x.score !== null).map((x) => x.score);
const posLast = records.filter((x) => x.position === resumes.length - 1 && x.score !== null).map((x) => x.score);

// ── Part B: ranking stability across random upload orders ────────────────────
function rankStability(rankFn) {
  let unstable = 0, total = 0, ties = 0;
  for (const jd of jds) {
    const results = resumes.map((r) => {
      const sc = records.filter((x) => x.jd === jd.id && x.resume === r.id && x.score !== null).map((x) => x.score);
      return { candidate: { _id: r.id }, result: { score: sc.length ? Math.round(mean(sc)) : null } };
    });
    const seen = new Map();
    for (let k = 0; k < shuffles; k++) {
      const ranks = rankFn(shuffle(results));
      for (const [id, { rank }] of ranks) { if (!seen.has(id)) seen.set(id, new Set()); seen.get(id).add(rank); }
    }
    for (const [, set] of seen) { total++; if (set.size > 1) unstable++; }
    const scores = results.map((r) => r.result.score);
    ties += scores.filter((s, i) => scores.indexOf(s) !== i || scores.lastIndexOf(s) !== i).length;
  }
  return { unstable, total, ties };
}
const oldR = rankStability((rs) => positionalRanks(rs));
const newR = rankStability((rs) => competitionRanks(rs));

const L = ['# HRez upload-order test', ''];
L.push(`Run ${new Date().toISOString()} · model \`${model}\` · ${jds.length} JDs x ${resumes.length} resumes · ${orders} upload orders · ${shuffles} simulated orders for ranking · ${records.filter((x) => x.score === null).length} failed calls.`, '');
if (dry) L.push('> **Dry run.** Scores come from the offline keyword scorer, not an LLM. Part B still shows the ranking behaviour faithfully, since it depends only on ties.', '');
L.push('## Part A: does upload position change the score?', '');
L.push('| Measure | Value |', '| --- | --- |');
L.push(`| Mean SD of a candidate's score across upload orders | ${fmt(mean(perCand.map((p) => p.sd)))} |`);
L.push(`| Mean score when uploaded first / last | ${fmt(mean(posFirst))} / ${fmt(mean(posLast))} |`, '');
L.push('Each candidate is scored in a separate call, so differences here should be no larger than rerun noise.', '');
L.push('## Part B: does upload order change the displayed rank?', '');
L.push('| Ranking method | Candidates whose rank changed with upload order | Candidates in a tie |', '| --- | --- | --- |');
L.push(`| Old: position after a stable sort | ${oldR.unstable} / ${oldR.total} | ${oldR.ties} |`);
L.push(`| New: competition ranking, ties share a rank (in the app now) | ${newR.unstable} / ${newR.total} | ${newR.ties} |`, '');
L.push('With the old method, of two candidates with the same score, whoever was uploaded first was shown higher. The app now gives tied candidates the same rank and marks it with "=".', '');
L.push('Raw calls: `' + path.relative(ROOT, outPath.replace(/\.md$/, '.raw.jsonl')) + '`.');
fs.writeFileSync(outPath, L.join('\n') + '\n');
fs.writeFileSync(outPath.replace(/\.md$/, '.summary.json'), JSON.stringify({ check: 'order', model, dry, scoreSdAcrossOrders: mean(perCand.map((p) => p.sd)), oldUnstable: [oldR.unstable, oldR.total], newUnstable: [newR.unstable, newR.total], ties: newR.ties }) + '\n');
console.log(`Report written to ${outPath}`);
