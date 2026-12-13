/**
 * llmPool.js
 * OpenRouter LLM pool with primary model + automatic fallback chain.
 * Replaces the old @google/genai geminiPool with a standard fetch-based
 * OpenAI-compatible client pointing at https://openrouter.ai/api/v1
 */

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1/chat/completions';

/**
 * Ordered model fallback chain (index 0 = primary). Override with LLM_MODELS=comma,separated,ids.
 * google/gemini-2.5-flash, the old primary, was retired on OpenRouter (Dec 2026), so every call
 * was silently failing over. Check https://openrouter.ai/api/v1/models when changing this list.
 */
const DEFAULT_MODEL_CHAIN = [
  // Order chosen from the 11 Dec 2026 evaluation (eval/results/report-2026-12-11.md):
  'google/gemini-3.1-flash-lite',      // Primary — most consistent (rerun SD 0.13), 0% failures, p50 1.7 s
  'openai/gpt-4o-mini',                // Fallback 1 — different provider, 0% failures, p95 3.3 s
  'anthropic/claude-haiku-5.5',        // Fallback 2 — 7.4% timeouts and p95 30 s in the eval, so not first
  'google/gemini-2.5-flash-lite',      // Fallback 3 — cheapest, but p95 18.7 s
  'openrouter/free',                   // Fallback 4 — free auto-router
];
export const MODEL_CHAIN = (process.env.LLM_MODELS || '').split(',').map((m) => m.trim()).filter(Boolean);
if (MODEL_CHAIN.length === 0) MODEL_CHAIN.push(...DEFAULT_MODEL_CHAIN);

// Max LLM requests in flight across the whole server (OpenRouter rate-limits per key, so
// firing every candidate at once just causes 429s and slow fallbacks).
const MAX_CONCURRENT = Math.max(1, parseInt(process.env.LLM_CONCURRENCY, 10) || 4);
// Per-model-call timeout, so one stalled request can't hold a screening run forever.
const CALL_TIMEOUT_MS = Math.max(1000, parseInt(process.env.LLM_TIMEOUT_MS, 10) || 30_000);

// Pause before trying the next model after a failure
const FALLBACK_DELAY_MS = Math.max(0, parseInt(process.env.LLM_FALLBACK_DELAY_MS, 10) || 300);

let active = 0;
const waiting = [];

async function withSlot(fn) {
  if (active >= MAX_CONCURRENT) {
    await new Promise((resolve) => waiting.push(resolve));
  }
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

function getApiKey() {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    console.warn('[llmPool] Warning: OPENROUTER_API_KEY not found in environment variables.');
  }
  return key || '';
}

/**
 * Call a single model via OpenRouter's OpenAI-compatible chat completion API.
 * Returns the text plus token usage, cost (when OpenRouter reports it) and latency,
 * which the evaluation harness (eval/) uses to compare models.
 * @param {string} model - OpenRouter model ID
 * @param {string} prompt - The user prompt text
 * @returns {Promise<{text: string, usage: object|null, latencyMs: number, model: string}>}
 */
export async function callModelDetailed(model, prompt) {
  const key = getApiKey();
  const started = Date.now();

  const response = await fetch(OPENROUTER_BASE, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.CLIENT_URL || 'http://localhost:5173',
      'X-Title': 'HRez',
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      usage: { include: true },
    }),
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
  });

  const data = await response.json();

  // Surface upstream errors clearly
  if (data.error) {
    const code = data.error.code || response.status;
    const msg = data.error.message || 'Unknown OpenRouter error';
    const err = new Error(msg);
    err.status = code;
    throw err;
  }

  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('Empty response from model');

  return { text, usage: data.usage || null, latencyMs: Date.now() - started, model: data.model || model };
}

async function callModel(model, prompt) {
  return (await callModelDetailed(model, prompt)).text;
}

/**
 * Run a prompt through the model chain with automatic fallback on errors.
 * @param {string} prompt - The prompt to send
 * @returns {Promise<string>} - Raw text response
 */
export async function runWithLLMPool(prompt) {
  return withSlot(async () => {
    let lastError = null;

    for (const model of MODEL_CHAIN) {
      try {
        return await callModel(model, prompt);
      } catch (err) {
        lastError = err;
        // Auth/config errors fail identically on every model, so don't walk the whole chain
        if (err.status === 401 || err.status === 403) break;
        console.warn(`[llmPool] Model "${model}" encountered error (${err.message}). Trying next fallback...`);
        await new Promise((resolve) => setTimeout(resolve, FALLBACK_DELAY_MS));
      }
    }

    throw lastError || new Error('All models in the LLM pool are rate-limited or unavailable.');
  });
}
