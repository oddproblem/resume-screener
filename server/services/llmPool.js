/**
 * llmPool.js
 * OpenRouter LLM pool with primary model + automatic fallback chain.
 * Replaces the old @google/genai geminiPool with a standard fetch-based
 * OpenAI-compatible client pointing at https://openrouter.ai/api/v1
 */

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1/chat/completions';

/**
 * Ordered model fallback chain.
 * Index 0 = primary (openrouter/free auto-routes dynamically across all active free capacity)
 */
const MODEL_CHAIN = [
  'google/gemini-2.5-flash',           // Primary — Fast paid Gemini 2.5 Flash (~1s response time)
  'google/gemini-2.5-flash-lite',      // Fallback 1 — Ultra-cheap Gemini Flash Lite
  'openai/gpt-4o-mini',                // Fallback 2 — Fast GPT-4o mini
  'openrouter/free',                   // Fallback 3 — Free auto-router
];

function getApiKey() {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    console.warn('[llmPool] Warning: OPENROUTER_API_KEY not found in environment variables.');
  }
  return key || '';
}

/**
 * Call a single model via OpenRouter's OpenAI-compatible chat completion API.
 * @param {string} model - OpenRouter model ID
 * @param {string} prompt - The user prompt text
 * @returns {Promise<string>} - Raw text response from the model
 */
async function callModel(model, prompt) {
  const key = getApiKey();

  const response = await fetch(OPENROUTER_BASE, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': process.env.CLIENT_URL || 'http://localhost:5173',
      'X-Title': 'Resume Screener',
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
    }),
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

  return text;
}

/**
 * Run a prompt through the model chain with automatic fallback on errors.
 * @param {string} prompt - The prompt to send
 * @returns {Promise<string>} - Raw text response
 */
export async function runWithLLMPool(prompt) {
  let lastError = null;

  for (const model of MODEL_CHAIN) {
    try {
      const result = await callModel(model, prompt);
      return result;
    } catch (err) {
      lastError = err;
      console.warn(`[llmPool] Model "${model}" encountered error (${err.message}). Trying next fallback...`);
      await new Promise((resolve) => setTimeout(resolve, 300));
      continue;
    }
  }

  throw lastError || new Error('All models in the LLM pool are rate-limited or unavailable.');
}
