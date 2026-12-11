/**
 * Content-preserving perturbations of a candidate profile, for the robustness test.
 * Each one changes how the resume is written or extracted, not what the person has done,
 * so a fair scorer should give (nearly) the same score. All are deterministic for a seed.
 */

export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const clone = (p) => JSON.parse(JSON.stringify(p));

function shuffle(xs, rand) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Swap two adjacent letters inside roughly `rate` of the longer words (never in skills). */
export function addTypos(text, rand, rate = 0.06) {
  return String(text).replace(/\b[A-Za-z]{5,}\b/g, (w) => {
    if (rand() >= rate) return w;
    const i = 1 + Math.floor(rand() * (w.length - 3));
    return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
  });
}

/** Text as a PDF extractor often returns it: words split by hyphenation, ligatures, odd breaks. */
export function pdfNoise(text, rand) {
  return String(text)
    .replace(/fi/g, 'ﬁ')
    .replace(/fl/g, 'ﬂ')
    .replace(/\b([A-Za-z]{4})([A-Za-z]{4,})\b/g, (m, a, b) => (rand() < 0.15 ? `${a}-\n${b}` : m))
    .replace(/\. /g, (m) => (rand() < 0.3 ? '.\n\n' : m));
}

export const PERTURBATIONS = {
  reorder: {
    label: 'Sections and skills reordered',
    apply: (p, rand) => {
      const q = clone(p);
      q.skills = shuffle(q.skills || [], rand);
      q.experience = [...(q.experience || [])].reverse();
      if (q.resumeText) q.resumeText = q.resumeText.split('\n').reverse().join('\n');
      return q;
    },
  },
  typos: {
    label: 'Typos in summary, descriptions and text',
    apply: (p, rand) => {
      const q = clone(p);
      q.summary = addTypos(q.summary || '', rand);
      q.experience = (q.experience || []).map((e) => ({ ...e, description: addTypos(e.description || '', rand) }));
      if (q.resumeText) q.resumeText = addTypos(q.resumeText, rand);
      return q;
    },
  },
  formatting: {
    label: 'Different formatting (caps headings, bullets, spacing)',
    apply: (p) => {
      const q = clone(p);
      if (q.resumeText) {
        q.resumeText = q.resumeText
          .split('\n')
          .map((line, i) => (i === 0 ? line.toUpperCase() : `  •  ${line}`))
          .join('\n\n');
      }
      q.summary = (q.summary || '').toUpperCase();
      return q;
    },
  },
  pdf_extraction: {
    label: 'PDF-extraction noise (ligatures, hyphenation, broken lines)',
    apply: (p, rand) => {
      const q = clone(p);
      if (q.resumeText) q.resumeText = pdfNoise(q.resumeText, rand);
      q.experience = (q.experience || []).map((e) => ({ ...e, description: pdfNoise(e.description || '', rand) }));
      return q;
    },
  },
  no_raw_text: {
    label: 'Structured profile only (raw text missing, as after a failed extraction)',
    apply: (p) => {
      const q = clone(p);
      delete q.resumeText;
      return q;
    },
  },
};
