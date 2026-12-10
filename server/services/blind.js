/**
 * Blind screening: remove identity signals before a resume reaches the scorer.
 *
 * What is removed: name, email, phone, profile links, honorifics, gendered pronouns
 * and words, date of birth / age, institution names (education is kept as degree,
 * field and years), and any photo- or demographic-derived fields (photo, gender, dob,
 * age, marital status, nationality, religion, caste, parent names).
 * What is kept: skills, roles, companies, durations, project descriptions, degree level.
 *
 * Measured effect: eval/bias_test.js scores each resume with and without blind mode.
 */

const WITHHELD_INSTITUTION = '[institution withheld]';

const DROP_KEYS = [
  'email', 'phone', 'photo', 'image', 'avatar', 'picture', 'gender', 'sex', 'dob', 'dateOfBirth',
  'age', 'maritalStatus', 'nationality', 'religion', 'caste', 'fatherName', 'motherName', 'links',
];

const PRONOUNS = [
  [/\bhimself\b|\bherself\b/gi, 'themself'],
  [/\bhe\b|\bshe\b/gi, 'they'],
  [/\bhim\b/gi, 'them'],
  [/\bhis\b|\bhers\b/gi, 'their'],
  [/\bher\b/gi, 'their'],
];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function matchCase(source, replacement) {
  if (source === source.toUpperCase() && source.length > 1) return replacement.toUpperCase();
  if (source[0] === source[0].toUpperCase()) return replacement[0].toUpperCase() + replacement.slice(1);
  return replacement;
}

// Elite-tier markers and "<Name> University / College / Institute of <Name>" phrases
const INSTITUTION_PATTERNS = [
  /\b(?:IIT|NIT|IIIT|IIM|BITS|IISc|IISER|NIIT|AIIMS)\b(?:[\s,-]+[A-Z][A-Za-z]+){0,2}/g,
  /\b(?:[A-Z][\w.&'-]*\s+){0,6}(?:University|College|Institute|Vidyalaya|Vidyapeeth|Vishwavidyalaya)(?:\s+of\s+(?:[A-Z][\w.&'-]*\s*){1,6})?/g,
];

/**
 * Scrub identity signals from free text.
 * @param {string} text
 * @param {{ names?: string[], institutions?: string[] }} known - strings to remove verbatim
 */
export function scrubText(text, { names = [], institutions = [] } = {}) {
  if (!text) return text;
  let out = String(text);

  // Specific known strings first (longest first so "Priya Sharma" goes before "Priya")
  const nameParts = new Set();
  for (const n of names.filter(Boolean)) {
    nameParts.add(n.trim());
    for (const part of n.trim().split(/\s+/)) if (part.replace(/\./g, '').length >= 3) nameParts.add(part);
  }
  for (const n of [...nameParts].sort((a, b) => b.length - a.length)) {
    out = out.replace(new RegExp(`\\b${escapeRe(n)}\\b`, 'gi'), 'Candidate');
  }
  for (const inst of institutions.filter((s) => s && s.trim().length >= 4).sort((a, b) => b.length - a.length)) {
    out = out.replace(new RegExp(escapeRe(inst.trim()), 'gi'), WITHHELD_INSTITUTION);
  }
  for (const re of INSTITUTION_PATTERNS) out = out.replace(re, WITHHELD_INSTITUTION);

  out = out
    .replace(/^.*\b(?:date of birth|d\.o\.b|dob|age|gender|sex|marital status|religion|caste|father'?s name|mother'?s name)\s*[:\-].*$/gim, '')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]')
    .replace(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,6}\b/g, (m) => (m.replace(/\D/g, '').length >= 10 ? '[phone]' : m))
    .replace(/\b(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com|github\.com|gitlab\.com|twitter\.com|x\.com|instagram\.com|facebook\.com)\/[^\s,;)]*/gi, '[profile link]')
    .replace(/\b(?:Mr|Mrs|Ms|Miss|Shri|Smt|Sri|Kumari)\.?\s+(?=[A-Z\[])/g, '')
    .replace(/\b(?:male|female|man|woman)\b/gi, '');

  for (const [re, rep] of PRONOUNS) out = out.replace(re, (m) => matchCase(m, rep));
  return out.replace(/[ \t]{2,}/g, ' ');
}

/**
 * Return a copy of a candidate profile with identity signals removed.
 * Does not modify the input.
 */
export function blindProfile(profile = {}) {
  const names = [profile.name].filter(Boolean);
  const institutions = (profile.education || []).map((e) => e?.institution).filter(Boolean);
  const known = { names, institutions };

  const copy = { ...profile };
  for (const key of DROP_KEYS) delete copy[key];

  copy.name = 'Candidate';
  copy.summary = scrubText(profile.summary, known);
  copy.resumeText = scrubText(profile.resumeText, known);
  copy.education = (profile.education || []).map((e) => {
    const { institution, ...rest } = e || {};
    return { ...rest, institution: WITHHELD_INSTITUTION };
  });
  copy.experience = (profile.experience || []).map((e) => ({
    ...e,
    description: scrubText(e?.description, known),
  }));
  copy.blinded = true;
  return copy;
}
