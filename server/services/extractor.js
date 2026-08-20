import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

/**
 * Strip markdown code fences and parse JSON from an LLM response.
 * Gemini sometimes wraps JSON in ```json ... ``` even when told not to.
 */
function parseJSON(raw) {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    // Last resort: find the outermost { } block
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) return JSON.parse(match[0]);
    throw new Error(`LLM returned non-JSON: ${cleaned.slice(0, 200)}`);
  }
}

// ─── Prompt ──────────────────────────────────────────────────────────────────

const buildExtractionPrompt = (resumeText) => `\
You are a precise resume parser. Extract structured information from the resume text below.
Return ONLY valid JSON — no markdown code blocks, no explanation, no extra text.
If a field cannot be determined, use null or an empty array.

Required output structure:
{
  "name": "Full Name or null",
  "email": "email@example.com or null",
  "phone": "phone number or null",
  "skills": ["skill1", "skill2"],
  "experience": [
    {
      "company": "Company Name",
      "role": "Job Title",
      "duration": "Jan 2022 – Mar 2024",
      "description": "What they did in 1–2 sentences"
    }
  ],
  "education": [
    {
      "degree": "B.Tech Computer Science",
      "institution": "University Name",
      "year": "2021 or null"
    }
  ],
  "summary": "A concise 2-sentence professional summary in third person."
}

Resume text:
---
${resumeText}
---`;

// ─── Exported function ────────────────────────────────────────────────────────

/**
 * Use Gemini to extract structured resume data from raw text.
 * @param {string} resumeText
 * @returns {Promise<object>}
 */
export async function extractResumeData(resumeText) {
  // Truncate to keep within Gemini's context window comfortably
  const truncated = resumeText.slice(0, 12000);

  const response = await ai.models.generateContent({
    model: 'gemini-3.6-flash',
    contents: buildExtractionPrompt(truncated),
  });

  return parseJSON(response.text);
}
