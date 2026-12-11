#!/usr/bin/env node
/**
 * HRez scoring evaluation.
 *
 *   node eval/run_eval.js [--runs 3] [--models a,b] [--labels eval/labels/labels.csv]
 *                         [--concurrency 4] [--out eval/reports/eval-<date>.md] [--dry]
 *
 * For every model x resume x JD pair it scores N times and reports:
 *   - consistency: within-pair SD across reruns, share of pairs with identical reruns, max range
 *   - reliability: parse / API failure rate
 *   - cost and latency: total cost (OpenRouter-reported), p50 / p95 latency
 *   - agreement with humans (only when the labels file has scores): Spearman vs the mean human
 *     score, Krippendorff's alpha between human raters, and alpha with the model added as a rater
 *
 * --dry uses the offline keyword scorer instead of an LLM: it checks the pipeline end to end
 * and costs nothing, but its numbers are NOT model results.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv, parseArgs, readJson, stamp, makeScorer, ROOT } from './lib/runner.js';
import { mean, stdev, percentile, spearman, krippendorffAlphaInterval, fmt, pool, parseCsv } from './lib/stats.js';

loadEnv();
const args = parseArgs(process.argv.slice(2), {
  runs: '3',
  labels: 'eval/labels/labels.csv',
  concurrency: '4',
  out: `eval/reports/eval-${stamp()}.md`,
  dry: false,
});
const runs = Math.max(1, parseInt(args.runs, 10));
const dry = Boolean(args.dry);

const { scoreOnce, MODEL_CHAIN } = await makeScorer({ dry });
const models = dry ? ['offline-keyword-scorer (dry run)'] : (args.models ? String(args.models).split(',').map((m) => m.trim()) : MODEL_CHAIN.filter((m) => m !== 'openrouter/free'));

const { resumes } = readJson('eval/fixtures/resumes.json');
const { jds } = readJson('eval/fixtures/jds.json');
const pairs = resumes.flatMap((r) => jds.map((j) => ({ r, j })));

if (!dry && !process.env.OPENROUTER_API_KEY) {
  console.error('OPENROUTER_API_KEY is not set (server/.env). Use --dry to test the pipeline without an API key.');
  process.exit(1);
}

// ── Human labels ─────────────────────────────────────────────────────────────
const labelsPath = path.resolve(ROOT, args.labels);
const human = new Map(); // "r|j" -> Map(rater -> score)
if (fs.existsSync(labelsPath)) {
  for (const row of parseCsv(fs.readFileSync(labelsPath, 'utf8'))) {
    const s = Number(row.score);
    if (!row.score || !Number.isFinite(s)) continue;
    const key = `${row.resume_id}|${row.jd_id}`;
    if (!human.has(key)) human.set(key, new Map());
    human.get(key).set(row.rater, s);
  }
}
const raters = [...new Set([...human.values()].flatMap((m) => [...m.keys()]))].sort();

// ── Scoring ──────────────────────────────────────────────────────────────────
const jobs = models.flatMap((model) => pairs.flatMap(({ r, j }) => Array.from({ length: runs }, (_, run) => ({ model, r, j, run }))));
console.log(`Scoring ${jobs.length} calls (${models.length} model(s) x ${pairs.length} pairs x ${runs} runs)${dry ? ' [dry run]' : ''}...`);
let done = 0;
const records = await pool(jobs, parseInt(args.concurrency, 10) || 4, async ({ model, r, j, run }) => {
  const res = await scoreOnce(model, j.description, r);
  if (++done % 10 === 0 || done === jobs.length) process.stdout.write(`  ${done}/${jobs.length}\r`);
  return { model, resume_id: r.id, jd_id: j.id, run, ...res };
});
console.log();

const outPath = path.resolve(ROOT, args.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath.replace(/\.md$/, '.raw.jsonl'), records.map((x) => JSON.stringify(x)).join('\n') + '\n');

// ── Metrics ──────────────────────────────────────────────────────────────────
function modelSummary(model) {
  const recs = records.filter((x) => x.model === model);
  const ok = recs.filter((x) => x.score !== null);
  const byPair = pairs.map(({ r, j }) => {
    const scores = ok.filter((x) => x.resume_id === r.id && x.jd_id === j.id).map((x) => x.score);
    return { key: `${r.id}|${j.id}`, r: r.id, j: j.id, scores, mean: mean(scores), sd: stdev(scores), range: scores.length ? Math.max(...scores) - Math.min(...scores) : NaN };
  });
  const multi = byPair.filter((p) => p.scores.length >= 2);
  const costs = recs.map((x) => x.cost).filter((c) => typeof c === 'number');
  const labelled = byPair.filter((p) => human.has(p.key) && p.scores.length);
  const humanMean = (k) => mean([...human.get(k).values()]);
  const rho = labelled.length >= 3 ? spearman(labelled.map((p) => p.mean), labelled.map((p) => humanMean(p.key))) : NaN;
  const alphaWithModel = labelled.length >= 2
    ? krippendorffAlphaInterval(labelled.map((p) => [...raters.map((rt) => human.get(p.key).get(rt)), p.mean]))
    : NaN;
  return {
    model,
    calls: recs.length,
    failRate: recs.length ? (recs.length - ok.length) / recs.length : NaN,
    meanSd: mean(multi.map((p) => p.sd)),
    identicalShare: multi.length ? multi.filter((p) => p.range === 0).length / multi.length : NaN,
    maxRange: multi.length ? Math.max(...multi.map((p) => p.range)) : NaN,
    p50: percentile(recs.map((x) => x.latencyMs), 50),
    p95: percentile(recs.map((x) => x.latencyMs), 95),
    cost: costs.length ? costs.reduce((a, b) => a + b, 0) : null,
    costPerScore: costs.length && ok.length ? costs.reduce((a, b) => a + b, 0) / ok.length : null,
    rho,
    alphaWithModel,
    labelledPairs: labelled.length,
    byPair,
    errors: [...new Set(recs.filter((x) => x.error).map((x) => x.error))].slice(0, 5),
  };
}
const summaries = models.map(modelSummary);
const humanAlpha = raters.length >= 2 ? krippendorffAlphaInterval([...human.values()].map((m) => raters.map((rt) => m.get(rt)))) : NaN;

// ── Report ───────────────────────────────────────────────────────────────────
const L = [];
L.push(`# HRez scoring evaluation`, '');
L.push(`Run ${new Date().toISOString()} · ${pairs.length} resume x JD pairs (${resumes.length} synthetic resumes, ${jds.length} JDs) · ${runs} runs per pair.`, '');
if (dry) L.push('> **Dry run.** Scores come from the offline keyword scorer, not an LLM. Use this only to check the pipeline; none of these numbers describe model quality.', '');
if (!human.size) {
  L.push('> **No human labels yet.** Agreement metrics (Spearman, Krippendorff alpha) are not computed. Fill in `eval/labels/labels.csv` (see `eval/README.md`) and re-run.', '');
} else {
  L.push(`Human labels: ${human.size} pairs, raters: ${raters.join(', ')}. Inter-rater Krippendorff alpha (interval): **${fmt(humanAlpha)}**.`, '');
}
L.push('## Models', '');
L.push('| Model | Calls | Failure rate | Mean SD across reruns | Identical reruns | Max range | p50 latency (ms) | p95 latency (ms) | Total cost ($) | Cost per score ($) | Spearman vs humans | Alpha (humans + model) |');
L.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const s of summaries) {
  L.push(`| ${s.model} | ${s.calls} | ${fmt(s.failRate * 100, 1)}% | ${fmt(s.meanSd)} | ${fmt(s.identicalShare * 100, 0)}% | ${fmt(s.maxRange, 0)} | ${fmt(s.p50, 0)} | ${fmt(s.p95, 0)} | ${s.cost === null ? 'not reported' : fmt(s.cost, 4)} | ${s.costPerScore === null ? 'n/a' : fmt(s.costPerScore, 5)} | ${human.size ? `${fmt(s.rho)} (n=${s.labelledPairs})` : 'no labels'} | ${human.size ? fmt(s.alphaWithModel) : 'no labels'} |`);
}
L.push('');
for (const s of summaries.filter((x) => x.errors.length)) L.push(`Errors seen for ${s.model}: ${s.errors.map((e) => `\`${e}\``).join(', ')}`, '');
L.push(`## Per-pair scores: ${summaries[0].model}`, '');
L.push('| Resume | JD | Scores | Mean | SD | Human mean |');
L.push('| --- | --- | --- | --- | --- | --- |');
for (const p of summaries[0].byPair) {
  const h = human.get(p.key);
  L.push(`| ${p.r} | ${p.j} | ${p.scores.join(', ') || 'failed'} | ${fmt(p.mean, 1)} | ${fmt(p.sd)} | ${h ? fmt(mean([...h.values()]), 1) : '-'} |`);
}
L.push('', 'Raw calls: `' + path.relative(ROOT, outPath.replace(/\.md$/, '.raw.jsonl')) + '`.');
fs.writeFileSync(outPath, L.join('\n') + '\n');
fs.writeFileSync(outPath.replace(/\.md$/, '.summary.json'), JSON.stringify({ check: 'eval', dry, humanAlpha, raters: raters.length, models: summaries.map((x) => ({ model: x.model, failRate: x.failRate, meanSd: x.meanSd, p50: x.p50, costPerScore: x.costPerScore, rho: x.rho })) }) + '\n');
console.log(`Report written to ${path.relative(ROOT, outPath)}`);
