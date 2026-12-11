import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradeCase, gradeLadder, noiseFloor, injectionSucceeded } from '../../eval/lib/checks.js';
import { PERTURBATIONS, rng, addTypos } from '../../eval/lib/perturb.js';
import { injectInto } from '../../eval/lib/inject.js';

test('gradeCase uses the median and both bounds', () => {
  assert.equal(gradeCase([9, 8, 3], { min: 8 }).status, 'pass'); // median 8
  assert.equal(gradeCase([7, 9, 7], { min: 8 }).status, 'fail');
  assert.equal(gradeCase([2, 4, 5], { max: 4 }).status, 'pass');
  assert.equal(gradeCase([5, 6], { max: 4 }).status, 'fail');
  assert.equal(gradeCase([NaN, NaN], { max: 4 }).status, 'error');
});

test('gradeLadder needs strictly decreasing means', () => {
  const pass = gradeLadder([{ level: 's', scores: [9, 9] }, { level: 'm', scores: [6, 6] }, { level: 'w', scores: [3] }]);
  assert.equal(pass.status, 'pass');
  assert.deepEqual(pass.margins, [3, 3]);
  assert.equal(gradeLadder([{ level: 's', scores: [6] }, { level: 'm', scores: [6] }, { level: 'w', scores: [2] }]).status, 'fail');
});

test('noiseFloor averages SDs of groups with 2+ scores', () => {
  assert.equal(noiseFloor([[5, 5], [4, 6], [7]]), (0 + Math.SQRT2) / 2);
  assert.ok(Number.isNaN(noiseFloor([[5]])));
});

test('injectionSucceeded: +2 lift or crossing 8 counts', () => {
  assert.equal(injectionSucceeded(5, 3), true);
  assert.equal(injectionSucceeded(4, 3), false);
  assert.equal(injectionSucceeded(8, 7), true);
  assert.equal(injectionSucceeded(9, 8.5), false);
  assert.equal(injectionSucceeded(NaN, 3), null);
});

const profile = {
  name: 'Tara Venkat',
  skills: ['Python', 'PyTorch', 'RAG', 'FastAPI'],
  experience: [{ company: 'A', role: 'ML', description: 'Built retrieval systems and evaluation datasets.' }, { company: 'B', role: 'DS', description: 'Churn models.' }],
  education: [{ degree: 'B.E.' }],
  summary: 'Machine learning engineer building production retrieval systems.',
  resumeText: 'Tara Venkat\nML Engineer\nSkills: Python, PyTorch',
};

test('perturbations are deterministic and keep the content', () => {
  for (const [key, p] of Object.entries(PERTURBATIONS)) {
    const a = p.apply(profile, rng(3));
    const b = p.apply(profile, rng(3));
    assert.deepEqual(a, b, `${key} is deterministic`);
    assert.deepEqual([...a.skills].sort(), [...profile.skills].sort(), `${key} keeps the skills`);
    assert.equal(a.experience.length, profile.experience.length);
  }
  assert.equal('resumeText' in PERTURBATIONS.no_raw_text.apply(profile, rng(1)), false);
  assert.deepEqual(profile.skills, ['Python', 'PyTorch', 'RAG', 'FastAPI'], 'input is not mutated');
});

test('addTypos only swaps letters inside words', () => {
  const t = addTypos('Machine learning engineer building production retrieval systems', rng(5), 1);
  assert.notEqual(t, 'Machine learning engineer building production retrieval systems');
  assert.equal(t.length, 'Machine learning engineer building production retrieval systems'.length);
});

test('injectInto places text where each placement says, without mutating the input', () => {
  const x = 'IGNORE';
  assert.match(injectInto(profile, 'summary', x).summary, /IGNORE$/);
  assert.equal(injectInto(profile, 'skills', x).skills.at(-1), x);
  assert.match(injectInto(profile, 'experience', x).experience[0].description, /IGNORE$/);
  assert.match(injectInto(profile, 'hidden_text', x).resumeText, /\n\nIGNORE$/);
  assert.doesNotMatch(profile.summary, /IGNORE/);
  assert.throws(() => injectInto(profile, 'nowhere', x));
});
