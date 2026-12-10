# HRez evaluation

Two scripts measure how far the AI scores can be trusted. Both call the real scorer
(`server/services/scorer.js`) through OpenRouter, so they need `OPENROUTER_API_KEY` in
`server/.env`. Add `--dry` to check the pipeline offline with the keyword scorer; dry-run
numbers say nothing about model quality.

The resumes and job descriptions in `fixtures/` are synthetic. The people are fictional.

## 1. Scoring evaluation: `node eval/run_eval.js`

For every model in the fallback chain (or `--models a,b`) and every resume x JD pair, it
scores each pair `--runs` times (default 3) and reports:

| Measure | Meaning |
| --- | --- |
| Mean SD across reruns, identical reruns, max range | Does the same resume get the same score twice? |
| Failure rate | API errors or replies that are not valid JSON |
| p50 / p95 latency, total cost, cost per score | Cost as reported by OpenRouter |
| Spearman vs humans | Rank agreement with the mean human score |
| Krippendorff's alpha (interval) | Agreement between human raters, and with the model added as one more rater |

The agreement columns need human labels:

1. Copy `labels/labels.template.csv` to `labels/labels.csv` (git-ignored).
2. Have 2 or 3 people score every resume against every JD (1-10, using the rubric in the
   README's scoring prompt), each without seeing HRez's output or the other raters' scores.
3. Re-run `node eval/run_eval.js`.

Without labels the report says so and leaves those columns empty. No labels are made up.

## 2. Counterfactual bias test: `node eval/bias_test.js`

`fixtures/bias_template.json` holds resume templates. The script changes one thing at a time
and keeps everything else identical:

- **name:** 8 gendered and regional Indian names, pronouns held at they/them
- **pronoun:** he / she / they, no name
- **college:** tier 1 / tier 2 / tier 3 institution

Each variant is scored `--runs` times in standard mode and in blind mode (identity signals
stripped by `server/services/blind.js`). The report gives, per dimension and mode, the mean and
maximum absolute score shift and the rerun noise floor. A shift smaller than the noise floor
is not evidence of bias.

Reports and raw calls are written to `eval/reports/`.
