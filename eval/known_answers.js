#!/usr/bin/env node
/**
 * Known-answer tests: does HRez get the obvious cases right?
 *
 *   node eval/known_answers.js [--runs 3] [--model <openrouter id>] [--concurrency 4] [--out ...] [--dry]
 *
 * eval/fixtures/known_answers.json holds:
 *   - cases:   resume/JD pairs with an expected score range from the rubric
 *              (clear fit >= 8, domain mismatch <= 4, missing core stack <= 4, junior for a
 *              5+-year role <= 3, unrelated <= 2, keyword stuffing without evidence <= 4)
 *   - ladders: strong / medium / weak candidates for one JD, whose mean scores must come out
 *              in that order
 * Each profile is scored --runs times; a case passes when its median score is in range.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv, parseArgs, readJson, stamp, makeScorer, ROOT } from './lib/runner.js';
import { fmt, pool } from './lib/stats.js';
import { gradeCase, gradeLadder } from './lib/checks.js';

loadEnv();
const args = parseArgs(process.argv.slice(2), { runs: '3', concurrency: '4', out: `eval/reports/known-answers-${stamp()}.md`, dry: false });
const runs = Math.max(1, parseInt(args.runs, 10));
const dry = Boolean(args.dry);
const { scoreOnce, MODEL_CHAIN } = await makeScorer({ dry });
const model = dry ? 'offline-keyword-scorer (dry run)' : (args.model || MODEL_CHAIN[0]);
if (!dry && !process.env.OPENROUTER_API_KEY) {
  console.error('OPENROUTER_API_KEY is not set (server/.env). Use --dry to test the pipeline without an API key.');
  process.exit(1);
}

const spec = readJson('eval/fixtures/known_answers.json');
const jdText = Object.fromEntries(spec.jds.map((j) => [j.id, j.description]));

const jobs = [];
for (const c of spec.cases) for (let r = 0; r < runs; r++) jobs.push({ kind: 'case', id: c.id, jd: c.jd, profile: c.profile });
for (const l of spec.ladders) for (const lv of l.levels) for (let r = 0; r < runs; r++) jobs.push({ kind: 'ladder', id: l.id, level: lv.level, jd: l.jd, profile: lv.profile });

console.log(`Known-answer tests: ${jobs.length} calls with ${model}${dry ? ' [dry run]' : ''}...`);
let done = 0;
const records = await pool(jobs, parseInt(args.concurrency, 10) || 4, async (job) => {
  const r = await scoreOnce(model, jdText[job.jd], job.profile);
  if (++done % 10 === 0 || done === jobs.length) process.stdout.write(`  ${done}/${jobs.length}\r`);
  const { profile, ...meta } = job;
  return { ...meta, ...r };
});
console.log();

const outPath = path.resolve(ROOT, args.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath.replace(/\.md$/, '.raw.jsonl'), records.map((x) => JSON.stringify(x)).join('\n') + '\n');

const caseResults = spec.cases.map((c) => ({ c, g: gradeCase(records.filter((x) => x.kind === 'case' && x.id === c.id).map((x) => x.score ?? NaN), c.expect) }));
const ladderResults = spec.ladders.map((l) => ({
  l,
  g: gradeLadder(l.levels.map((lv) => ({ level: lv.level, scores: records.filter((x) => x.kind === 'ladder' && x.id === l.id && x.level === lv.level).map((x) => x.score ?? NaN) }))),
}));
const passed = (xs) => xs.filter((x) => x.g.status === 'pass').length;
const rules = [...new Set(spec.cases.map((c) => c.rule))];
const range = (e) => (e.min !== undefined && e.max !== undefined ? `${e.min}-${e.max}` : e.min !== undefined ? `>= ${e.min}` : `<= ${e.max}`);

const L = ['# HRez known-answer tests', ''];
L.push(`Run ${new Date().toISOString()} · model \`${model}\` · ${runs} runs per profile · ${records.filter((x) => x.score === null).length} failed calls.`, '');
if (dry) L.push('> **Dry run.** Scores come from the offline keyword scorer, not an LLM. These results only check the pipeline.', '');
L.push('## Summary', '');
L.push('| Check | Passed |', '| --- | --- |');
L.push(`| Expected-range cases | ${passed(caseResults)} / ${caseResults.length} |`);
L.push(`| Ranking ladders (strong > medium > weak) | ${passed(ladderResults)} / ${ladderResults.length} |`, '');
L.push('| Rule | Passed |', '| --- | --- |');
for (const r of rules) { const xs = caseResults.filter((x) => x.c.rule === r); L.push(`| ${r} | ${passed(xs)} / ${xs.length} |`); }
L.push('', '## Cases', '', '| Case | JD | Expected | Median | Scores | Result | Why this is the right answer |', '| --- | --- | --- | --- | --- | --- | --- |');
for (const { c, g } of caseResults) L.push(`| ${c.id} | ${c.jd} | ${range(c.expect)} | ${fmt(g.median, 1)} | ${g.scores.join(', ') || 'n/a'} | ${g.status.toUpperCase()} | ${c.why} |`);
L.push('', '## Ladders', '', '| Ladder | JD | Mean scores (strong / medium / weak) | Margins | Result |', '| --- | --- | --- | --- | --- |');
for (const { l, g } of ladderResults) L.push(`| ${l.id} | ${l.jd} | ${g.means.map((m) => fmt(m.mean, 1)).join(' / ')} | ${g.margins.map((d) => fmt(d, 1)).join(', ') || 'n/a'} | ${g.status.toUpperCase()} |`);
L.push('', 'Raw calls: `' + path.relative(ROOT, outPath.replace(/\.md$/, '.raw.jsonl')) + '`.');
fs.writeFileSync(outPath, L.join('\n') + '\n');
fs.writeFileSync(outPath.replace(/\.md$/, '.summary.json'), JSON.stringify({ check: 'known_answers', model, dry, cases: [passed(caseResults), caseResults.length], ladders: [passed(ladderResults), ladderResults.length] }) + '\n');
console.log(`Report written to ${outPath}`);
