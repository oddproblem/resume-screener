import { test, mock, afterEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.OPENROUTER_API_KEY = 'test-key';
process.env.LLM_MODELS = 'model/a';
process.env.LLM_FALLBACK_DELAY_MS = '1';

const { parseJSON, fallbackSemanticScorer, scoreCandidate, buildScoringPrompt } = await import('../services/scorer.js');

afterEach(() => mock.restoreAll());

const SENIOR_AI_JD = 'Senior ML Engineer. 5+ years experience. Python, PyTorch, LangChain, RAG, AWS, Docker.';
const strong = {
  name: 'Test Strong',
  skills: ['Python', 'PyTorch', 'LangChain', 'RAG', 'AWS', 'Docker'],
  experience: [{ company: 'Acme', role: 'ML Engineer', duration: '6 years', description: 'Built RAG systems with PyTorch' }],
  summary: 'Machine learning engineer.',
};
const student = {
  name: 'Test Student',
  skills: ['HTML5', 'CSS'],
  experience: [],
  summary: 'Undergraduate student interested in web design.',
};

test('parseJSON strips markdown fences', () => {
  assert.deepEqual(parseJSON('```json\n{"score": 7}\n```'), { score: 7 });
});

test('parseJSON recovers JSON wrapped in prose', () => {
  assert.deepEqual(parseJSON('Here you go: {"score": 4, "verdict": "Maybe"} thanks'), { score: 4, verdict: 'Maybe' });
});

test('parseJSON throws on non-JSON output', () => {
  assert.throws(() => parseJSON('I cannot score this resume.'), /non-JSON/);
});

test('fallback scorer keeps scores inside 1-10', () => {
  for (const c of [strong, student, {}]) {
    const { score } = fallbackSemanticScorer(SENIOR_AI_JD, c);
    assert.ok(score >= 1 && score <= 10, `score ${score} out of range`);
  }
});

test('fallback scorer: a matching senior candidate outranks a student for a senior AI role', () => {
  const s = fallbackSemanticScorer(SENIOR_AI_JD, strong);
  const j = fallbackSemanticScorer(SENIOR_AI_JD, student);
  assert.ok(s.score > j.score, `${s.score} should beat ${j.score}`);
  assert.ok(j.score <= 4, 'junior with no core stack should be capped low');
  assert.equal(j.verdict, 'Not Recommended');
});

test('scoreCandidate falls back to the offline scorer and flags it when every model fails', async () => {
  mock.method(globalThis, 'fetch', async () => { throw new Error('network down'); });
  const r = await scoreCandidate(SENIOR_AI_JD, strong);
  assert.equal(r.fallback, true);
  assert.ok(Number.isInteger(r.score));
});

test('scoreCandidate returns the parsed LLM result', async () => {
  mock.method(globalThis, 'fetch', async () => ({
    status: 200,
    json: async () => ({ choices: [{ message: { content: '{"score": 8, "verdict": "Recommended", "strengths": [], "gaps": [], "justification": "ok"}' } }] }),
  }));
  const r = await scoreCandidate(SENIOR_AI_JD, strong);
  assert.equal(r.score, 8);
  assert.equal(r.fallback, undefined);
});

test('blind mode keeps the name out of the prompt sent to the model', async () => {
  let sentPrompt = '';
  mock.method(globalThis, 'fetch', async (_url, init) => {
    sentPrompt = JSON.parse(init.body).messages[0].content;
    return { status: 200, json: async () => ({ choices: [{ message: { content: '{"score": 6}' } }] }) };
  });
  const r = await scoreCandidate(SENIOR_AI_JD, { ...strong, name: 'Zoravar Mehta', resumeText: 'Zoravar Mehta, IIT Bombay. He built RAG.' }, { blind: true });
  assert.equal(r.blind, true);
  assert.doesNotMatch(sentPrompt, /Zoravar|Mehta|IIT Bombay|\bHe\b/);
  // sanity: without blind mode the name does reach the prompt
  assert.match(buildScoringPrompt(SENIOR_AI_JD, { ...strong, name: 'Zoravar Mehta' }), /Zoravar Mehta/);
});
