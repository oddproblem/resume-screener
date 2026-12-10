import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectDuplicates, SIMILARITY_THRESHOLD } from '../../client/src/utils/similarityEngine.js';

const base = {
  _id: 'a',
  name: 'Rohan Verma',
  email: 'rohan.verma@example.com',
  skills: ['Python', 'FastAPI', 'Docker', 'PostgreSQL', 'React'],
  experience: [{ company: 'Acme', role: 'Backend Engineer', description: 'Built APIs in FastAPI' }],
  education: [{ degree: 'B.Tech', institution: 'Example University' }],
  summary: 'Backend engineer building Python APIs and data pipelines',
  rawText: 'Rohan Verma backend engineer Python FastAPI Docker PostgreSQL React Acme APIs pipelines',
};

test('the same resume uploaded twice is flagged', () => {
  const dup = { ...base, _id: 'b' };
  const map = detectDuplicates([base, dup]);
  assert.ok(map.has('a') && map.has('b'));
  assert.ok(map.get('a')[0].score >= SIMILARITY_THRESHOLD);
});

test('a lightly edited copy with a different email format is still flagged', () => {
  const edited = { ...base, _id: 'b', email: 'rohanverma@example.com', name: 'Rohan K. Verma', skills: [...base.skills, 'Redis'] };
  assert.ok(detectDuplicates([base, edited]).has('b'));
});

test('a different person with a different profile is not flagged', () => {
  const other = {
    _id: 'c',
    name: 'Meera Pillai',
    email: 'meera.p@example.org',
    skills: ['Figma', 'UX Research', 'Design Systems'],
    experience: [{ company: 'Studio X', role: 'Product Designer', description: 'Led design system work' }],
    education: [{ degree: 'B.Des', institution: 'Design School' }],
    summary: 'Product designer focused on research and accessibility',
    rawText: 'Meera Pillai product designer Figma UX research accessibility design systems',
  };
  assert.equal(detectDuplicates([base, other]).size, 0);
});

test('the threshold argument is respected', () => {
  const dup = { ...base, _id: 'b' };
  assert.equal(detectDuplicates([base, dup], 1.01).size, 0);
});
