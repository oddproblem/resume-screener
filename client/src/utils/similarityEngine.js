/**
 * Deep Resume Similarity Engine
 * 
 * Computes multi-dimensional similarity between candidate profiles.
 * Goes far beyond name matching — analyzes skills, experience, education,
 * summary text, email patterns, and more using weighted composite scoring.
 */

const SIMILARITY_THRESHOLD = 0.55;

/**
 * Jaccard similarity: |A ∩ B| / |A ∪ B|
 */
function jaccardSimilarity(setA, setB) {
  if (!setA?.length && !setB?.length) return 0;
  if (!setA?.length || !setB?.length) return 0;

  const a = new Set(setA.map(s => s.toLowerCase().trim()));
  const b = new Set(setB.map(s => s.toLowerCase().trim()));

  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }

  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Tokenize text into meaningful words (lowercase, no stopwords)
 */
const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'is', 'was', 'are', 'were', 'be', 'been',
  'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
  'could', 'should', 'may', 'might', 'shall', 'can', 'this', 'that',
  'these', 'those', 'i', 'we', 'you', 'he', 'she', 'it', 'they', 'me',
  'us', 'him', 'her', 'them', 'my', 'our', 'your', 'his', 'its', 'their',
  'as', 'if', 'not', 'no', 'so', 'up', 'out', 'about', 'into', 'over',
  'after', 'before', 'between', 'through', 'during', 'above', 'below',
  'all', 'each', 'every', 'both', 'few', 'more', 'most', 'other', 'some',
  'such', 'than', 'too', 'very', 'just', 'also', 'only',
]);

function tokenize(text) {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOPWORDS.has(w));
}

/**
 * Word overlap ratio between two text blocks
 */
function textSimilarity(textA, textB) {
  const tokensA = tokenize(textA);
  const tokensB = tokenize(textB);
  if (tokensA.length === 0 && tokensB.length === 0) return 0;
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  return jaccardSimilarity(tokensA, tokensB);
}

/**
 * Compare experience entries deeply — match on company names, roles, descriptions
 */
function experienceSimilarity(expA, expB) {
  if (!expA?.length && !expB?.length) return 0;
  if (!expA?.length || !expB?.length) return 0;

  const companiesA = expA.map(e => (e.company || '').toLowerCase().trim()).filter(Boolean);
  const companiesB = expB.map(e => (e.company || '').toLowerCase().trim()).filter(Boolean);
  const companySim = jaccardSimilarity(companiesA, companiesB);

  const rolesA = expA.map(e => (e.role || '').toLowerCase().trim()).filter(Boolean);
  const rolesB = expB.map(e => (e.role || '').toLowerCase().trim()).filter(Boolean);
  const roleSim = jaccardSimilarity(rolesA, rolesB);

  // Also compare experience descriptions
  const descA = expA.map(e => e.description || '').join(' ');
  const descB = expB.map(e => e.description || '').join(' ');
  const descSim = textSimilarity(descA, descB);

  return companySim * 0.4 + roleSim * 0.35 + descSim * 0.25;
}

/**
 * Compare education entries
 */
function educationSimilarity(eduA, eduB) {
  if (!eduA?.length && !eduB?.length) return 0;
  if (!eduA?.length || !eduB?.length) return 0;

  const instA = eduA.map(e => (e.institution || '').toLowerCase().trim()).filter(Boolean);
  const instB = eduB.map(e => (e.institution || '').toLowerCase().trim()).filter(Boolean);
  const instSim = jaccardSimilarity(instA, instB);

  const degA = eduA.map(e => (e.degree || '').toLowerCase().trim()).filter(Boolean);
  const degB = eduB.map(e => (e.degree || '').toLowerCase().trim()).filter(Boolean);
  const degSim = jaccardSimilarity(degA, degB);

  return instSim * 0.6 + degSim * 0.4;
}

/**
 * Email domain similarity
 */
function emailSimilarity(emailA, emailB) {
  if (!emailA || !emailB) return 0;
  const a = emailA.toLowerCase().trim();
  const b = emailB.toLowerCase().trim();

  if (a === b) return 1;

  // Compare local parts (before @)
  const localA = a.split('@')[0] || '';
  const localB = b.split('@')[0] || '';

  // Levenshtein-like character overlap for short strings
  const charsA = new Set(localA.split(''));
  const charsB = new Set(localB.split(''));
  let overlap = 0;
  for (const c of charsA) {
    if (charsB.has(c)) overlap++;
  }
  const charSim = (charsA.size + charsB.size) > 0 
    ? (2 * overlap) / (charsA.size + charsB.size) 
    : 0;

  // Check if one local part contains the other
  const containsSim = (localA.includes(localB) || localB.includes(localA)) ? 0.6 : 0;

  return Math.max(charSim * 0.5, containsSim);
}

/**
 * Name similarity — checks for partial matches, initials, reordered names
 */
function nameSimilarity(nameA, nameB) {
  if (!nameA || !nameB) return 0;
  const a = nameA.toLowerCase().trim();
  const b = nameB.toLowerCase().trim();

  if (a === b) return 1;

  const partsA = a.split(/\s+/);
  const partsB = b.split(/\s+/);

  // Check overlap of name parts
  const partsSim = jaccardSimilarity(partsA, partsB);

  // Check if one contains the other
  const containsSim = (a.includes(b) || b.includes(a)) ? 0.7 : 0;

  return Math.max(partsSim, containsSim);
}

/**
 * Compute deep similarity between two candidates.
 * Returns a score from 0 to 1 with a breakdown of contributing factors.
 */
function computeSimilarity(candidateA, candidateB) {
  const weights = {
    skills: 0.30,
    experience: 0.25,
    education: 0.10,
    summary: 0.15,
    name: 0.08,
    email: 0.05,
    rawText: 0.07,
  };

  const breakdown = {
    skills: jaccardSimilarity(candidateA.skills, candidateB.skills),
    experience: experienceSimilarity(candidateA.experience, candidateB.experience),
    education: educationSimilarity(candidateA.education, candidateB.education),
    summary: textSimilarity(candidateA.summary, candidateB.summary),
    name: nameSimilarity(candidateA.name, candidateB.name),
    email: emailSimilarity(candidateA.email, candidateB.email),
    rawText: textSimilarity(candidateA.rawText, candidateB.rawText),
  };

  let compositeScore = 0;
  for (const [key, weight] of Object.entries(weights)) {
    compositeScore += (breakdown[key] || 0) * weight;
  }

  return {
    score: Math.round(compositeScore * 100) / 100,
    breakdown,
    isFlagged: compositeScore >= SIMILARITY_THRESHOLD,
  };
}

/**
 * Run pairwise similarity detection across all candidates.
 * Returns a Map of candidateId -> [{ matchId, matchName, score, breakdown }]
 */
export function detectDuplicates(candidates, threshold = SIMILARITY_THRESHOLD) {
  const duplicateMap = new Map();

  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i];
      const b = candidates[j];
      const result = computeSimilarity(a, b);

      if (result.score >= threshold) {
        const idA = a._id || `idx-${i}`;
        const idB = b._id || `idx-${j}`;

        if (!duplicateMap.has(idA)) duplicateMap.set(idA, []);
        if (!duplicateMap.has(idB)) duplicateMap.set(idB, []);

        duplicateMap.get(idA).push({
          matchId: idB,
          matchName: b.name || b.fileName,
          score: result.score,
          breakdown: result.breakdown,
        });

        duplicateMap.get(idB).push({
          matchId: idA,
          matchName: a.name || a.fileName,
          score: result.score,
          breakdown: result.breakdown,
        });
      }
    }
  }

  return duplicateMap;
}

export { SIMILARITY_THRESHOLD };
