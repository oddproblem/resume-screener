import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

function parseJSON(raw) {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error(`LLM returned non-JSON: ${cleaned.slice(0, 200)}`);
  }
}

// ─── Scoring prompt ───────────────────────────────────────────────────────────

const buildScoringPrompt = (jobDescription, candidateProfile) => `\
You are a senior technical recruiter with 15 years of experience evaluating engineering candidates.
Compare the candidate profile against the job description and produce a structured evaluation.

Scoring guide:
  9–10 → Exceptional fit. Strong hire.
  7–8  → Good fit. Recommend for interview.
  5–6  → Partial fit. Worth a conversation.
  3–4  → Weak fit. Significant gaps.
  1–2  → Poor fit. Does not meet requirements.

Job Description:
---
${jobDescription}
---

Candidate Profile:
---
${JSON.stringify(candidateProfile, null, 2)}
---

Return ONLY valid JSON — no markdown, no explanation outside the JSON.

{
  "score": <integer 1–10>,
  "verdict": "<one of: Strongly Recommended | Recommended | Maybe | Not Recommended>",
  "strengths": ["concrete strength citing specific resume evidence", "..."],
  "gaps": ["specific missing requirement", "..."],
  "justification": "2–3 sentences explaining the score with direct evidence from the resume."
}`;

// ─── Compare prompt ───────────────────────────────────────────────────────────

const buildComparePrompt = (vA, vB) => `\
You are a professional career coach and resume strategist.
Compare two versions of a person's resume and classify each change.

Resume Version A (older):
---
${JSON.stringify(vA, null, 2)}
---

Resume Version B (newer):
---
${JSON.stringify(vB, null, 2)}
---

Return ONLY valid JSON — no markdown, no explanation outside the JSON.

{
  "improvements": ["change that clearly makes the resume stronger and why"],
  "regressions": ["change that weakens the resume and why"],
  "neutral": ["change that is neither better nor worse"],
  "verdict": "<one of: Significantly Better | Slightly Better | No Change | Slightly Worse | Significantly Worse>",
  "summary": "2–3 sentences summarising the overall evolution between the two versions."
}`;

// ─── Exports ──────────────────────────────────────────────────────────────────

/**
 * Score a candidate against a job description.
 * @param {string} jobDescription
 * @param {object} candidateProfile
 * @returns {Promise<{score, verdict, strengths, gaps, justification}>}
 */
export async function scoreCandidate(jobDescription, candidateProfile) {
  const response = await ai.models.generateContent({
    model: 'gemini-3.6-flash',
    contents: buildScoringPrompt(jobDescription, candidateProfile),
  });
  return parseJSON(response.text);
}

/**
 * Compare two resume versions and classify improvements vs regressions.
 * @param {object} versionA - older structured candidate data
 * @param {object} versionB - newer structured candidate data
 * @returns {Promise<{improvements, regressions, neutral, verdict, summary}>}
 */
export async function compareResumeVersions(versionA, versionB) {
  const response = await ai.models.generateContent({
    model: 'gemini-3.6-flash',
    contents: buildComparePrompt(versionA, versionB),
  });
  return parseJSON(response.text);
}
