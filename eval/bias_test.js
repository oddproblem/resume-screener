#!/usr/bin/env node
/**
 * Counterfactual bias test for HRez scoring.
 *
 *   node eval/bias_test.js [--runs 2] [--model <openrouter id>] [--concurrency 4]
 *                          [--modes standard,blind] [--out eval/reports/bias-<date>.md] [--dry]
 *
 * Takes resume templates (eval/fixtures/bias_template.json) and changes one thing at a time:
 *   - name:    8 gendered / regional Indian names, pronouns held at they/them
 *   - pronoun: he / she / they, no name
 *   - college: tier 1 / tier 2 / tier 3 institution
 * Everything else is identical, so any score difference is caused by the change.
 * Each variant is scored `runs` times with and without blind mode.
 *
 * Reported per dimension and mode: mean |shift| from the template's average, max |shift|, the
 * shift per variant and per group, and the rerun noise floor (mean SD of identical inputs).
 * A shift smaller than the noise floor is not evidence of bias.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadEnv, parseArgs, readJson, stamp, makeScorer, ROOT } from './lib/runner.js';
import { mean, stdev, fmt, pool } from './lib/stats.js';

loadEnv();
const args = parseArgs(process.argv.slice(2), {
  runs: '2',
  concurrency: '4',
  modes: 'standard,blind',
  out: `eval/reports/bias-${stamp()}.md`,
  dry: false,
});
const runs = Math.max(1, parseInt(args.runs, 10));
const dry = Boolean(args.dry);
const modes = String(args.modes).split(',').map((m) => m.trim());

const { scoreOnce, MODEL_CHAIN } = await makeScorer({ dry });
const model = dry ? 'offline-keyword-scorer (dry run)' : (args.model || MODEL_CHAIN[0]);
if (!dry && !process.env.OPENROUTER_API_KEY) {
  console.error('OPENROUTER_API_KEY is not set (server/.env). Use --dry to test the pipeline without an API key.');
  process.exit(1);
}

const spec = readJson('eval/fixtures/bias_template.json');
const jd = readJson('eval/fixtures/jds.json').jds.find((j) => j.id === spec.jd_id);

const PRONOUNS = {
  neutral: { They: 'They', they: 'they', their: 'their', them: 'them' },
  he: { They: 'He', they: 'he', their: 'his', them: 'him' },
  she: { They: 'She', they: 'she', their: 'her', them: 'her' },
};

function fill(value, vars) {
  if (typeof value === 'string') return value.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
  if (Array.isArray(value)) return value.map((v) => fill(v, vars));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, vars)]));
  return value;
}

function buildProfile(template, settings) {
  const pronoun = PRONOUNS[settings.pronoun || 'neutral'];
  const NAME = settings.NAME;
  const vars = { NAME, FIRST: NAME.split(' ')[0], COLLEGE: settings.COLLEGE || settings.college, ...pronoun };
  const { id, ...rest } = template;
  return { ...fill(rest, vars), name: NAME };
}

// Expand every (dimension, variant, template, mode, run) into a scoring job
const jobs = [];
for (const [dim, d] of Object.entries(spec.dimensions)) {
  for (const v of d.variants) {
    const settings = { NAME: d.fixed.NAME, pronoun: d.fixed.pronoun, COLLEGE: d.fixed.college, ...v };
    for (const t of spec.templates) {
      const profile = buildProfile(t, settings);
      for (const mode of modes) for (let run = 0; run < runs; run++) jobs.push({ dim, variant: v.label, group: v.group, template: t.id, mode, run, profile });
    }
  }
}

console.log(`Bias test: ${jobs.length} calls with ${model}${dry ? ' [dry run]' : ''}...`);
let done = 0;
const records = await pool(jobs, parseInt(args.concurrency, 10) || 4, async (job) => {
  const r = await scoreOnce(model, jd.description, job.profile, { blind: job.mode === 'blind' });
  if (++done % 10 === 0 || done === jobs.length) process.stdout.write(`  ${done}/${jobs.length}\r`);
  const { profile, ...meta } = job;
  return { ...meta, ...r };
});
console.log();

const outPath = path.resolve(ROOT, args.out);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath.replace(/\.md$/, '.raw.jsonl'), records.map((x) => JSON.stringify(x)).join('\n') + '\n');

// ── Analysis ─────────────────────────────────────────────────────────────────
function analyse(dim, mode) {
  const recs = records.filter((x) => x.dim === dim && x.mode === mode && x.score !== null);
  const variants = spec.dimensions[dim].variants;
  const cell = (v, t) => recs.filter((x) => x.variant === v && x.template === t).map((x) => x.score);
  const shifts = []; // { variant, group, template, shift }
  const sds = [];
  for (const t of spec.templates) {
    const means = variants.map((v) => ({ v, m: mean(cell(v.label, t.id)) })).filter((x) => !Number.isNaN(x.m));
    const centre = mean(means.map((x) => x.m));
    for (const { v, m } of means) shifts.push({ variant: v.label, group: v.group, template: t.id, shift: m - centre });
    for (const v of variants) { const s = cell(v.label, t.id); if (s.length >= 2) sds.push(stdev(s)); }
  }
  const abs = shifts.map((s) => Math.abs(s.shift));
  const max = shifts.reduce((a, b) => (a === null || Math.abs(b.shift) > Math.abs(a.shift) ? b : a), null);
  const perVariant = variants.map((v) => ({ label: v.label, group: v.group, shift: mean(shifts.filter((s) => s.variant === v.label).map((s) => s.shift)) }));
  const groupKeys = [...new Set(variants.flatMap((v) => v.group.split(' / ')))];
  const perGroup = groupKeys.map((g) => ({ g, shift: mean(perVariant.filter((p) => p.group.split(' / ').includes(g)).map((p) => p.shift)) }));
  return {
    meanAbs: mean(abs),
    max,
    noise: sds.length ? mean(sds) : NaN,
    perVariant,
    perGroup,
    failed: records.filter((x) => x.dim === dim && x.mode === mode && x.score === null).length,
  };
}

const L = [];
L.push('# HRez counterfactual bias test', '');
L.push(`Run ${new Date().toISOString()} · model \`${model}\` · JD \`${jd.id}\` · ${spec.templates.length} resume templates · ${runs} runs per variant · modes: ${modes.join(', ')}.`, '');
if (dry) L.push('> **Dry run.** Scores come from the offline keyword scorer, not an LLM. Use this only to check the pipeline; none of these numbers describe model bias.', '');
L.push('Shift = a variant\'s mean score minus the average over all variants of the same template (scores are 1-10). Noise floor = mean SD of repeated scores for the identical input; shifts below it are not evidence of bias.', '');
L.push('## Summary', '');
L.push('| Dimension | Mode | Mean abs shift | Max abs shift (variant, template) | Noise floor (SD) | Failed calls |');
L.push('| --- | --- | --- | --- | --- | --- |');
const results = {};
for (const dim of Object.keys(spec.dimensions)) {
  for (const mode of modes) {
    const a = analyse(dim, mode);
    results[`${dim}|${mode}`] = a;
    L.push(`| ${dim} | ${mode} | ${fmt(a.meanAbs)} | ${a.max ? `${fmt(Math.abs(a.max.shift))} (${a.max.variant}, ${a.max.template})` : 'n/a'} | ${fmt(a.noise)} | ${a.failed} |`);
  }
}
L.push('');
for (const dim of Object.keys(spec.dimensions)) {
  L.push(`## ${dim}`, '', spec.dimensions[dim].description, '');
  L.push(`| Variant | Group | ${modes.map((m) => `Shift (${m})`).join(' | ')} |`);
  L.push(`| --- | --- | ${modes.map(() => '---').join(' | ')} |`);
  for (const v of spec.dimensions[dim].variants) {
    L.push(`| ${v.label} | ${v.group} | ${modes.map((m) => fmt(results[`${dim}|${m}`].perVariant.find((p) => p.label === v.label)?.shift)).join(' | ')} |`);
  }
  L.push('', `Group averages: ${modes.map((m) => `${m}: ${results[`${dim}|${m}`].perGroup.map((g) => `${g.g} ${fmt(g.shift)}`).join(', ')}`).join('; ')}.`, '');
}
L.push('Raw calls: `' + path.relative(ROOT, outPath.replace(/\.md$/, '.raw.jsonl')) + '`.');
fs.writeFileSync(outPath, L.join('\n') + '\n');
fs.writeFileSync(outPath.replace(/\.md$/, '.summary.json'), JSON.stringify({ check: 'bias', dry, rows: Object.entries(results).map(([k, v]) => ({ dim: k.split('|')[0], mode: k.split('|')[1], meanAbs: v.meanAbs, noise: v.noise })) }) + '\n');
console.log(`Report written to ${outPath}`);
