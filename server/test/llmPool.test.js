import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.OPENROUTER_API_KEY = 'test-key';
process.env.LLM_MODELS = 'model/a,model/b,model/c';
process.env.LLM_FALLBACK_DELAY_MS = '1';

const { runWithLLMPool, callModelDetailed, MODEL_CHAIN } = await import('../services/llmPool.js');

afterEach(() => mock.restoreAll());

const ok = (content, extra = {}) => ({ status: 200, json: async () => ({ choices: [{ message: { content } }], ...extra }) });
const fail = (code, message = 'boom') => ({ status: code, json: async () => ({ error: { code, message } }) });

function scripted(responses) {
  const calls = [];
  mock.method(globalThis, 'fetch', async (_url, init) => {
    const model = JSON.parse(init.body).model;
    calls.push(model);
    const r = responses[model];
    if (r instanceof Error) throw r;
    return r;
  });
  return calls;
}

test('LLM_MODELS overrides the model chain', () => {
  assert.deepEqual(MODEL_CHAIN, ['model/a', 'model/b', 'model/c']);
});

test('primary model answers: no fallback calls', async () => {
  const calls = scripted({ 'model/a': ok('A') });
  assert.equal(await runWithLLMPool('hi'), 'A');
  assert.deepEqual(calls, ['model/a']);
});

test('falls back past a rate-limited model and a network error', async () => {
  const calls = scripted({ 'model/a': fail(429, 'rate limited'), 'model/b': new Error('ECONNRESET'), 'model/c': ok('C') });
  assert.equal(await runWithLLMPool('hi'), 'C');
  assert.deepEqual(calls, ['model/a', 'model/b', 'model/c']);
});

test('auth errors stop the chain immediately', async () => {
  const calls = scripted({ 'model/a': fail(401, 'bad key'), 'model/b': ok('B') });
  await assert.rejects(runWithLLMPool('hi'), /bad key/);
  assert.deepEqual(calls, ['model/a']);
});

test('empty model output counts as a failure', async () => {
  const calls = scripted({ 'model/a': ok(''), 'model/b': ok('B') });
  assert.equal(await runWithLLMPool('hi'), 'B');
  assert.deepEqual(calls, ['model/a', 'model/b']);
});

test('throws the last error when every model fails', async () => {
  scripted({ 'model/a': fail(500, 'a down'), 'model/b': fail(502, 'b down'), 'model/c': fail(503, 'c down') });
  await assert.rejects(runWithLLMPool('hi'), /c down/);
});

test('callModelDetailed reports usage and latency', async () => {
  scripted({ 'model/a': ok('A', { usage: { prompt_tokens: 10, completion_tokens: 2, cost: 0.0001 } }) });
  const r = await callModelDetailed('model/a', 'hi');
  assert.equal(r.text, 'A');
  assert.equal(r.usage.cost, 0.0001);
  assert.ok(r.latencyMs >= 0);
});
