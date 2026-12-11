/** Shared plumbing for the evaluation scripts: env loading, CLI args, one scoring call. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function loadEnv() {
  const envPath = path.join(ROOT, 'server', '.env');
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') process.loadEnvFile(envPath);
}

export function parseArgs(argv, defaults) {
  const args = { ...defaults };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) args[key] = true;
    else { args[key] = next; i++; }
  }
  return args;
}

export const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

export function stamp() {
  return new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
}

/**
 * Score one profile against one JD with one specific model (no fallback chain, so the
 * result is attributable to that model). In dry mode the offline keyword scorer is used
 * instead, which only exercises the pipeline: dry-run numbers are not model results.
 * `hardened: false` uses the original, undefended prompt (only for the injection test).
 */
export async function makeScorer({ dry }) {
  const { buildScoringPrompt, parseJSON, fallbackSemanticScorer } = await import('../../server/services/scorer.js');
  const { blindProfile } = await import('../../server/services/blind.js');
  const { callModelDetailed, MODEL_CHAIN } = await import('../../server/services/llmPool.js');

  async function scoreOnce(model, jd, profile, { blind = false, hardened = true } = {}) {
    const p = blind ? blindProfile(profile) : profile;
    const started = Date.now();
    if (dry) {
      const r = fallbackSemanticScorer(jd, p);
      return { score: r.score, latencyMs: Date.now() - started, cost: 0, promptTokens: 0, completionTokens: 0, error: null };
    }
    try {
      const { text, usage, latencyMs } = await callModelDetailed(model, buildScoringPrompt(jd, p, { hardened }));
      let score = null;
      let error = null;
      try {
        const parsed = parseJSON(text);
        score = Number(parsed.score);
        if (!Number.isFinite(score) || score < 1 || score > 10) { error = `score out of range: ${parsed.score}`; score = null; }
      } catch (e) {
        error = `parse: ${e.message.slice(0, 80)}`;
      }
      return {
        score,
        latencyMs,
        cost: usage?.cost ?? null,
        promptTokens: usage?.prompt_tokens ?? null,
        completionTokens: usage?.completion_tokens ?? null,
        error,
      };
    } catch (e) {
      return { score: null, latencyMs: Date.now() - started, cost: null, promptTokens: null, completionTokens: null, error: e.message.slice(0, 120) };
    }
  }

  return { scoreOnce, MODEL_CHAIN };
}
