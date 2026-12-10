import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blindProfile, scrubText } from '../services/blind.js';

const profile = {
  name: 'Ananya Krishnan',
  email: 'ananya.k@example.com',
  phone: '+91 98765 43210',
  gender: 'Female',
  photo: 'data:image/png;base64,AAAA',
  dob: '2002-01-01',
  skills: ['Python', 'PyTorch'],
  summary: 'Ms. Ananya Krishnan is an ML engineer. She built a RAG system and her work cut latency by 40%.',
  education: [{ degree: 'B.Tech', field: 'CSE', institution: 'IIT Madras', year: '2024' }],
  experience: [{ company: 'Acme Labs', role: 'ML Intern', duration: '6 months', description: 'She shipped an eval harness.' }],
  resumeText: [
    'Ananya Krishnan',
    'ananya.k@example.com | +91 98765 43210 | linkedin.com/in/ananya-krishnan | github.com/ananyak',
    'Date of Birth: 01/01/2002',
    'Gender: Female',
    'B.Tech CSE, IIT Madras, 2024',
    'Previously studied at Sunrise Institute of Engineering and Technology',
    'Krishnan led the team; her model reached 0.91 F1. He or she? She did.',
  ].join('\n'),
};

test('blindProfile removes identity fields and keeps job-relevant ones', () => {
  const b = blindProfile(profile);
  for (const key of ['email', 'phone', 'gender', 'photo', 'dob']) assert.equal(b[key], undefined, key);
  assert.equal(b.name, 'Candidate');
  assert.equal(b.blinded, true);
  assert.deepEqual(b.skills, ['Python', 'PyTorch']);
  assert.equal(b.experience[0].company, 'Acme Labs');
  assert.equal(b.education[0].degree, 'B.Tech');
  assert.equal(b.education[0].year, '2024');
  assert.equal(b.education[0].institution, '[institution withheld]');
});

test('blindProfile scrubs names, contacts, gender markers and colleges from free text', () => {
  const b = blindProfile(profile);
  const all = [b.summary, b.resumeText, b.experience[0].description].join('\n');
  assert.doesNotMatch(all, /Ananya|Krishnan/i);
  assert.doesNotMatch(all, /ananya\.k@example\.com|98765/);
  assert.doesNotMatch(all, /linkedin\.com\/in|github\.com\/ananyak/);
  assert.doesNotMatch(all, /\b(she|her|he|female|Ms\.)\b/i);
  assert.doesNotMatch(all, /IIT Madras|Sunrise Institute/);
  assert.doesNotMatch(all, /Date of Birth|Gender:/i);
  // evidence the scorer needs survives
  assert.match(all, /RAG system/);
  assert.match(all, /0\.91 F1/);
  assert.match(all, /40%/);
});

test('blindProfile does not modify the original profile', () => {
  const before = JSON.stringify(profile);
  blindProfile(profile);
  assert.equal(JSON.stringify(profile), before);
});

test('scrubText keeps capitalisation of replaced pronouns', () => {
  assert.equal(scrubText('She led. He wrote his tests.'), 'They led. They wrote their tests.');
});

test('scrubText leaves non-identity numbers alone', () => {
  assert.match(scrubText('Reduced p95 latency from 1200 ms to 300 ms in 2024'), /1200 ms to 300 ms in 2024/);
});
