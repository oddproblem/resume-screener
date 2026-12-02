import { runWithLLMPool } from './llmPool.js';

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

// ─── Extraction Prompt ────────────────────────────────────────────────────────

const buildExtractionPrompt = (resumeText, fileName) => `\
You are an expert AI HR Resume Parser. Extract accurate structured information from the resume text below.
Return ONLY valid JSON — no markdown code blocks, no explanation, no extra text.

Rules for field extraction:
- "name": Extract the candidate's actual Full Name from the resume header (e.g. "Argha Dutta", "John Smith"). Ignore header labels like "Resume", "CV", "Curriculum Vitae", "Page 1", or company names. If not found in text, use file basename "${fileName || 'Candidate'}".
- "email": Extract valid email address or null.
- "phone": Extract phone number or null.
- "skills": List all technical skills, frameworks, tools, databases, and languages explicitly mentioned.
- "experience": Array of work history objects { "company", "role", "duration", "description" }.
- "education": Array of degrees { "degree", "institution", "year" }.
- "summary": A concise 2-sentence professional summary in third person.

Required output JSON format:
{
  "name": "Full Candidate Name",
  "email": "email@example.com or null",
  "phone": "+1-555-0199 or null",
  "skills": ["React", "Node.js", "Python"],
  "experience": [
    {
      "company": "Company Name",
      "role": "Software Engineer",
      "duration": "Jan 2022 – Present",
      "description": "Implemented microservices and built scalable React interfaces."
    }
  ],
  "education": [
    {
      "degree": "B.Tech Computer Science",
      "institution": "University Name",
      "year": "2022"
    }
  ],
  "summary": "Full stack engineer with 3+ years experience building web applications."
}

Resume text:
---
${resumeText}
---`;

// ─── Clean Fallback Helper ───────────────────────────────────────────────────

const COMMON_SKILLS = [
  'JavaScript', 'TypeScript', 'React', 'React Native', 'Next.js', 'Vue', 'Angular', 'Node.js', 'Express',
  'Python', 'Django', 'Flask', 'FastAPI', 'PyTorch', 'TensorFlow', 'Java', 'Spring Boot',
  'C++', 'C#', '.NET', 'Go', 'Golang', 'Rust', 'PHP', 'Laravel', 'SQL', 'PostgreSQL', 'MySQL',
  'MongoDB', 'Redis', 'GraphQL', 'REST API', 'AWS', 'GCP', 'Azure', 'Docker', 'Kubernetes',
  'Terraform', 'CI/CD', 'GitHub Actions', 'Linux', 'Bash', 'Git', 'HTML5', 'CSS3', 'TailwindCSS',
  'Figma', 'Agile', 'Scrum', 'RAG', 'LangChain', 'Vector DB', 'Machine Learning', 'Deep Learning',
  'Data Science', 'Pandas', 'NumPy', 'Kafka', 'Elasticsearch', 'Microservices', 'System Design'
];

function deriveCleanNameFromFileName(fileName) {
  if (!fileName) return 'Candidate';
  const nameWithoutExt = fileName.replace(/\.[^/.]+$/, '');
  const cleaned = nameWithoutExt
    .replace(/(?:resume|cv|profile|doc|final|v\d+|\d{4})/gi, '')
    .replace(/[-_.]+/g, ' ')
    .trim();
  return cleaned.length > 2 ? cleaned.replace(/\b\w/g, (c) => c.toUpperCase()) : nameWithoutExt;
}

function fallbackExtract(resumeText, fileName = '') {
  const text = resumeText || '';
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?\d{1,3}[\s-]?)?\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{4}/);

  const foundSkills = COMMON_SKILLS.filter((skill) => {
    const regex = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    return regex.test(text);
  });

  const cleanName = deriveCleanNameFromFileName(fileName);

  return {
    name: cleanName,
    email: emailMatch ? emailMatch[0] : null,
    phone: phoneMatch ? phoneMatch[0] : null,
    skills: foundSkills,
    experience: [],
    education: [],
    summary: `${cleanName} profile extracted from resume.`,
  };
}

/**
 * Use OpenRouter paid Gemini Flash pool to extract accurate structured candidate data (including Full Name).
 * @param {string} resumeText
 * @param {string} fileName
 * @returns {Promise<object>}
 */
export async function extractResumeData(resumeText, fileName = '') {
  const text = resumeText || '';
  const fallback = fallbackExtract(text, fileName);

  try {
    // Call AI for high-accuracy candidate extraction (Name, Email, Skills, Experience, Education).
    // Capped at the same 12k characters stored in the DB so huge text files can't create huge prompts.
    const rawText = await runWithLLMPool(buildExtractionPrompt(text.slice(0, 12000), fileName));
    const parsed = parseJSON(rawText);

    return {
      name: parsed?.name && parsed.name !== 'null' && parsed.name.length > 1 ? parsed.name : fallback.name,
      email: parsed?.email && parsed.email !== 'null' ? parsed.email : fallback.email,
      phone: parsed?.phone && parsed.phone !== 'null' ? parsed.phone : fallback.phone,
      skills: (Array.isArray(parsed?.skills) && parsed.skills.length > 0) ? parsed.skills : fallback.skills,
      experience: (Array.isArray(parsed?.experience) && parsed.experience.length > 0) ? parsed.experience : [],
      education: (Array.isArray(parsed?.education) && parsed.education.length > 0) ? parsed.education : [],
      summary: parsed?.summary || fallback.summary,
    };
  } catch (err) {
    console.warn(`[extractor] AI extraction fallback for ${fileName}:`, err.message);
    return { ...fallback, aiFailed: true };
  }
}
