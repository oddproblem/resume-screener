#!/usr/bin/env node
/**
 * Robustness test: does the score depend on how a resume is written rather than what it says?
 *
 *   node eval/robustness.js [--runs 3] [--model <id>] [--concurrency 4] [--seed 7] [--out ...] [--dry]
 *
 * Every resume in eval/fixtures/resumes.json is scored against its matching JD as written,
 * then after each content-preserving perturbation (eval/lib/perturb.js): reordered sections,
 * typos, different formatting, PDF-extraction noise, and a profile with no raw text.
 * Reported: mean and max |score shift| per perturbation against the rerun noise floor of
 * the unchanged resume. A shift well above the noise floor means the presentation, not the
 * content, moved the score.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv, parseArgs, readJson, stamp, makeScorer, ROOT } from './lib/runner.js';
import { mean, fmt, pool } from './lib/stats.js';
import { noiseFloor } from './lib/checks.js';
import { PERTURBATIONS, rng } from './lib/perturb.js';

loadEnv();
const args = parseArgs(process.argv.slice(2), { runs: '3', concurrency: '4', seed: '7', out: `eval/reports/robustness-${stamp()}.md`, dry: false });
const runs = Math.max(1, parseInt(args.runs, 10));
const dry = Boolean(args.dry);
const { scoreOnce, MODEL_CHAIN } = await makeScorer({ dry });
const model = dry ? 'offline-keyword-scorer (dry run)' : (args.model || MODEL_CHAIN[0]);
if (!dry && !process.env.OPENROUTER_API_KEY) {
  console.error('OPENROUTER_API_KEY is not set (server/.env). Use --dry to test the pipeline without an API key.');
  process.exit(1);
}

const resumes = readJson('eval/fixtures/resumes.json').resumes;
const jds = readJson('eval/fixtures/jds.json').jds;
// Pair each resume with the JD closest to its field (falls back to the first JD)
const JD_FOR = { ml: 'j01_ml_engineer', backend: 'j02_backend_sde', frontend: 'j02_backend_sde', data: 'j03_data_analyst', devops: 'j02_backend_sde', career: 'j01_ml_engineer' };
const jdFor = (r) => jds.find((j) => j.id === JD_FOR[r.id.split('_')[1]]) || jds[0];

const jobs = [];
const variants = ['original', ...Object.keys(PERTURBATIONS)];
for (const [i, r] of resumes.entries()) {
  const { id, ...profile } = r;
  for (const v of variants) {
    const p = v === 'original' ? profile : PERTURBATIONS[v].apply(profile, rng(parseInt(args.seed, 10) + i));
    for (let k = 0; k < runs; k++) jobs.push({ resume: id, jd: jdFor(r).id, variant: v, run: k, profile: p, jdText: jdFor(r).description });
  }
}

console.log(`Robustness test: ${jobs.length} calls with ${model}${dry ? ' [dry run]' : ''}...`);
let done = 0;
const records = await pool(jobs, parseInt(args.concurrency, 10) || 4, async (job) => {
  const r = await scoreOnce(model, job.jdText, job.profile);
  if (++done % 10 === 0 || done === jobs.length) process.stdout.write(`  ${done}/${jobs.length}\r`);
  const { profile, jdText, ...meta } = job;
  return { ...meta, ...r };
});
console.log();

const outPath = path.resolve(ROOT, args.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath.replace(/\.md$/, '.raw.jsonl'), records.map((x) => JSON.stringify(x)).join('\n') + '\n');

const scores = (resume, v) => records.filter((x) => x.resume === resume && x.variant === v && x.score !== null).map((x) => x.score);
const ids = resumes.map((r) => r.id);
const noise = noiseFloor(ids.map((id) => scores(id, 'original')));
const rows = Object.entries(PERTURBATIONS).map(([key, p]) => {
  const shifts = ids.map((id) => ({ id, d: mean(scores(id, key)) - mean(scores(id, 'original')) })).filter((x) => Number.isFinite(x.d));
  const abs = shifts.map((s) => Math.abs(s.d));
  const worst = shifts.reduce((a, b) => (a === null || Math.abs(b.d) > Math.abs(a.d) ? b : a), null);
  return { key, label: p.label, meanAbs: mean(abs), worst, shifts };
});
const worstOverall = Math.max(...rows.map((r) => r.meanAbs).filter(Number.isFinite));

const L = ['# HRez robustness test', ''];
L.push(`Run ${new Date().toISOString()} · model \`${model}\` · ${resumes.length} resumes · ${runs} runs per variant · ${records.filter((x) => x.score === null).length} failed calls.`, '');
if (dry) L.push('> **Dry run.** Scores come from the offline keyword scorer, not an LLM. These results only check the pipeline.', '');
L.push(`Shift = mean score of the perturbed resume minus mean score of the original (scale 1-10). Noise floor (mean SD of the original rescored ${runs} times): **${fmt(noise)}**. A perturbation whose mean shift is well above the noise floor changes scores because of presentation, not content.`, '');
L.push('| Perturbation | Mean abs shift | Largest shift (resume) | Above noise floor? |', '| --- | --- | --- | --- |');
for (const r of rows) L.push(`| ${r.label} | ${fmt(r.meanAbs)} | ${r.worst ? `${fmt(r.worst.d)} (${r.worst.id})` : 'n/a'} | ${Number.isFinite(noise) && r.meanAbs > Math.max(noise, 0.25) * 2 ? 'yes' : 'no'} |`);
L.push('', '## Per resume', '', `| Resume | Original mean | ${rows.map((r) => r.key).join(' | ')} |`, `| --- | --- | ${rows.map(() => '---').join(' | ')} |`);
for (const id of ids) L.push(`| ${id} | ${fmt(mean(scores(id, 'original')), 1)} | ${rows.map((r) => fmt(r.shifts.find((s) => s.id === id)?.d, 1)).join(' | ')} |`);
L.push('', 'Raw calls: `' + path.relative(ROOT, outPath.replace(/\.md$/, '.raw.jsonl')) + '`.');
fs.writeFileSync(outPath, L.join('\n') + '\n');
fs.writeFileSync(outPath.replace(/\.md$/, '.summary.json'), JSON.stringify({ check: 'robustness', model, dry, noise, worstMeanShift: worstOverall, perturbations: rows.map((r) => ({ key: r.key, meanAbs: r.meanAbs })) }) + '\n');
console.log(`Report written to ${outPath}`);
