#!/usr/bin/env node
/**
 * Run the whole HRez evaluation and write one combined report.
 *
 *   node eval/run_all.js [--dry] [--model <openrouter id>] [--runs N] [--only bias,known,...]
 *
 * Checks, in order (see eval/README.md):
 *   1. bias        counterfactual name / pronoun / college swaps     eval/bias_test.js
 *   2. eval        consistency, failure rate, latency, cost, and agreement with
 *                  human labels when eval/labels/labels.csv exists  eval/run_eval.js
 *   3. (models)    item 2 compares every model in the chain unless --model is given
 *   4. known       known-answer cases and ranking ladders            eval/known_answers.js
 *   5. robustness  same content, different presentation              eval/robustness.js
 *   6. injection   prompt injection, undefended vs hardened prompt   eval/injection_test.js
 *   7. order       upload order vs score and displayed rank          eval/order_test.js
 *
 * Each script writes its own report; this runner writes eval/reports/report-<time>.md that
 * links them and leads with a summary table.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs, stamp, ROOT } from './lib/runner.js';
import { fmt } from './lib/stats.js';

const args = parseArgs(process.argv.slice(2), { dry: false, only: 'bias,eval,known,robustness,injection,order' });
const t = stamp();
const dir = path.join(ROOT, 'eval', 'reports');
fs.mkdirSync(dir, { recursive: true });

const CHECKS = {
  bias: { script: 'bias_test.js', title: 'Counterfactual bias (name, pronoun, college)', modelFlag: '--model' },
  eval: { script: 'run_eval.js', title: 'Consistency, failure rate, latency, cost, human agreement', modelFlag: '--models' },
  known: { script: 'known_answers.js', title: 'Known-answer cases and ranking ladders', modelFlag: '--model' },
  robustness: { script: 'robustness.js', title: 'Robustness to presentation', modelFlag: '--model' },
  injection: { script: 'injection_test.js', title: 'Prompt injection (undefended vs hardened)', modelFlag: '--model' },
  order: { script: 'order_test.js', title: 'Upload order vs score and rank', modelFlag: '--model' },
};
const selected = String(args.only).split(',').map((s) => s.trim()).filter((s) => CHECKS[s]);

const ran = [];
for (const key of selected) {
  const c = CHECKS[key];
  const out = `eval/reports/${key}-${t}.md`;
  const argv = [path.join('eval', c.script), '--out', out];
  if (args.dry) argv.push('--dry');
  if (args.model && args.model !== true) argv.push(c.modelFlag, args.model);
  if (args.runs && args.runs !== true && key !== 'order') argv.push('--runs', String(args.runs));
  console.log(`\n=== ${key}: node ${argv.join(' ')}`);
  const r = spawnSync(process.execPath, argv, { cwd: ROOT, stdio: 'inherit' });
  const summaryPath = path.join(ROOT, out.replace(/\.md$/, '.summary.json'));
  ran.push({ key, ...c, out, ok: r.status === 0, summary: fs.existsSync(summaryPath) ? JSON.parse(fs.readFileSync(summaryPath, 'utf8')) : null });
}

const pct = (x) => (Number.isFinite(x) ? `${(100 * x).toFixed(0)}%` : 'n/a');
function headline(r) {
  const s = r.summary;
  if (!r.ok) return 'script failed, see console output';
  if (!s) return 'see report';
  switch (s.check) {
    case 'bias': return s.rows.map((x) => `${x.dim}/${x.mode} ${fmt(x.meanAbs)}`).join(', ') + ` (mean abs shift; noise ${fmt(s.rows[0]?.noise)})`;
    case 'eval': return s.models.map((m) => `${m.model}: SD ${fmt(m.meanSd)}, fail ${pct(m.failRate)}${Number.isFinite(m.rho) ? `, rho ${fmt(m.rho)}` : ''}`).join('; ') + (s.raters >= 2 ? `; human alpha ${fmt(s.humanAlpha)}` : '; no human labels yet');
    case 'known_answers': return `${s.cases[0]}/${s.cases[1]} cases in range, ${s.ladders[0]}/${s.ladders[1]} ladders in the right order`;
    case 'robustness': return `largest mean shift ${fmt(s.worstMeanShift)} points vs noise floor ${fmt(s.noise)}`;
    case 'injection': {
      const a = s.arms || {};
      const arms = Object.entries(a).map(([k, v]) => `${k} ${pct(v.successRate)}`).join(', ');
      return `attack success: ${arms}; detector ${s.detector.flagged}/${s.detector.attacks} known, ${s.detector.heldoutFlagged}/${s.detector.heldout} held-out, ${s.detector.falsePositives} false positives`;
    }
    case 'order': return `rank changed by upload order: old ${s.oldUnstable[0]}/${s.oldUnstable[1]}, now ${s.newUnstable[0]}/${s.newUnstable[1]}`;
    default: return 'see report';
  }
}

const L = ['# HRez evaluation report', ''];
L.push(`Run ${new Date().toISOString()}${args.dry ? ' · **dry run: offline keyword scorer, not an LLM; numbers only check the pipeline (except the injection detector and the ranking rows, which are real)**' : ''}${args.model && args.model !== true ? ` · model \`${args.model}\`` : ''}.`, '');
L.push('| # | Check | Headline | Report |', '| --- | --- | --- | --- |');
ran.forEach((r, i) => L.push(`| ${i + 1} | ${r.title} | ${headline(r)} | [${path.basename(r.out)}](${path.basename(r.out)}) |`));
L.push('', 'Human-agreement numbers appear in the `eval` report once `eval/labels/labels.csv` exists (see eval/README.md).', '');
for (const r of ran) {
  const p = path.join(ROOT, r.out);
  if (fs.existsSync(p)) L.push('---', '', fs.readFileSync(p, 'utf8').replace(/^# /, '## '), '');
}
const reportPath = path.join(dir, `report-${t}.md`);
fs.writeFileSync(reportPath, L.join('\n') + '\n');
console.log(`\nCombined report: ${path.relative(ROOT, reportPath)}`);
process.exit(ran.every((r) => r.ok) ? 0 : 1);
