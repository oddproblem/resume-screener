import { createContext, useContext, useState, useCallback } from 'react';
import { JOB_PRESETS, SAMPLE_CANDIDATES } from '../data/presets';
import api from '../api/client';
import { detectDuplicates } from '../utils/similarityEngine';

const ScreeningContext = createContext(null);

/** True for candidates stored on the server (Mongo ObjectId); only those can be mailed or checked. */
export const isStoredId = (id) => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);

export function ScreeningProvider({ children }) {
  // Step 1: Job Description
  const [selectedPresetId, setSelectedPresetId] = useState(JOB_PRESETS[0].id);
  const [jobTitle, setJobTitle] = useState(JOB_PRESETS[0].title);
  const [jobDescription, setJobDescription] = useState(JOB_PRESETS[0].description);
  const [savedJobId, setSavedJobId] = useState(null);

  // Step 2: Candidates (Full multi-candidate batch ingestion)
  const [candidates, setCandidates] = useState(SAMPLE_CANDIDATES);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);

  // Step 3: Screening Results (persists across route navigation)
  const [isScreening, setIsScreening] = useState(false);
  const [screeningProgress, setScreeningProgress] = useState(0);
  const [screeningStepText, setScreeningStepText] = useState('');
  const [results, setResults] = useState(null);
  const [screeningError, setScreeningError] = useState(null);
  // Blind screening: the server strips name, gender markers, institutions and contact details before scoring
  const [blindMode, setBlindMode] = useState(false);

  // Filters & Search
  const [verdictFilter, setVerdictFilter] = useState('ALL');
  const [minScore, setMinScore] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [duplicateMap, setDuplicateMap] = useState(new Map());

  // Step 4: Outreach — candidates picked for the next round, last mail sent per candidate,
  // and OSINT reports (all keyed by stored candidate ID)
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [mailStatus, setMailStatus] = useState({});
  const [osintReports, setOsintReports] = useState({});

  const toggleSelected = useCallback((id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const refreshMailStatus = useCallback(async (ids) => {
    const stored = (ids || []).filter(isStoredId);
    if (!stored.length) return;
    try {
      const { data } = await api.post('/api/mail/status', { candidateIds: stored });
      setMailStatus((prev) => ({ ...prev, ...(data.status || {}) }));
    } catch (e) {
      console.warn('Mail status:', e.message);
    }
  }, []);

  // Handle Preset Selection
  const handlePresetSelect = (presetId) => {
    setSelectedPresetId(presetId);
    const p = JOB_PRESETS.find((x) => x.id === presetId);
    if (p) {
      setJobTitle(p.title);
      setJobDescription(p.description);
    }
  };

  // Client-side parser helper fallback
  const parseCandidateLocally = (text, fileName) => {
    const raw = text || '';
    const catalog = [
      'JavaScript', 'TypeScript', 'React', 'React Native', 'Next.js', 'Vue', 'Angular', 'Node.js', 'Express',
      'Python', 'Django', 'Flask', 'FastAPI', 'PyTorch', 'TensorFlow', 'Java', 'Spring Boot',
      'C++', 'C#', '.NET', 'Go', 'Golang', 'Rust', 'PHP', 'Laravel', 'SQL', 'PostgreSQL', 'MySQL',
      'MongoDB', 'Redis', 'GraphQL', 'REST API', 'AWS', 'GCP', 'Azure', 'Docker', 'Kubernetes',
      'Terraform', 'CI/CD', 'GitHub Actions', 'Linux', 'Bash', 'Git', 'HTML5', 'CSS3', 'TailwindCSS',
      'Figma', 'Agile', 'Scrum', 'RAG', 'LangChain', 'Vector DB', 'Machine Learning', 'Deep Learning',
      'Data Science', 'Pandas', 'NumPy', 'Kafka', 'Elasticsearch', 'Microservices', 'System Design'
    ];

    const foundSkills = catalog.filter((skill) => {
      const regex = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      return regex.test(raw);
    });

    const emailMatch = raw.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const email = emailMatch ? emailMatch[0] : null;

    let name = fileName.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ').trim();
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0);
    for (const line of lines.slice(0, 5)) {
      if (line.includes('@') || line.includes('http') || line.length > 35 || line.length < 3) continue;
      if (/^[A-Z][a-z]+(\s+[A-Z][a-z]+)+/.test(line)) {
        name = line.replace(/[^a-zA-Z\s.]/g, '').trim();
        break;
      }
    }

    const rolePatterns = [
      /(?:Senior |Junior |Lead |Principal |Staff |Associate )?(?:Software|Full-?Stack|Frontend|Backend|DevOps|Cloud|Data|ML|AI|Systems|Security)\s+(?:Engineer|Developer|Architect|Specialist)/gi,
      /(?:Product|Project|Engineering|Technical)\s+(?:Manager|Lead|Director)/gi,
      /(?:Research\s+Scientist|Data\s+Scientist|Machine\s+Learning\s+Engineer)/gi
    ];

    const experience = [];
    const foundRoles = new Set();
    for (const pattern of rolePatterns) {
      let match;
      while ((match = pattern.exec(raw)) !== null && experience.length < 3) {
        const role = match[0].trim();
        if (!foundRoles.has(role.toLowerCase())) {
          foundRoles.add(role.toLowerCase());
          experience.push({
            role,
            company: 'Technology Enterprise',
            duration: '2+ years',
            description: `Hands-on architectural delivery and production feature execution as ${role}.`,
          });
        }
      }
    }

    if (experience.length === 0) {
      experience.push({
        role: 'Software Engineer',
        company: 'Technology Enterprise',
        duration: '2022 – Present',
        description: 'Engineered production systems and delivered scalable cloud infrastructure.',
      });
    }

    const eduMatch = raw.match(/(?:Bachelor|Master|B\.?Tech|B\.?S|M\.?S|M\.?Tech|Ph\.?D|Degree)[\s\w,.-]{3,60}/i);
    const education = [
      {
        degree: eduMatch ? eduMatch[0].trim() : 'B.Tech in Computer Science / Engineering',
        institution: 'University / Institute of Technology',
        year: '2023',
      },
    ];

    const summary = foundSkills.length > 0
      ? `${name} has technical proficiency in ${foundSkills.slice(0, 4).join(', ')}.`
      : (raw.slice(0, 150).replace(/\r?\n/g, ' ').trim() || `${name} profile extracted from resume.`);

    return {
      _id: 'cand-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6),
      fileName,
      name,
      email,
      skills: foundSkills,
      experience,
      education,
      summary,
      rawText: raw,
      ocrUsed: false,
    };
  };

  // Batch Upload Files
  const handleFileUpload = async (files) => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      files.forEach((f) => formData.append('resumes', f));

      const { data } = await api.post('/api/candidates/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const rows = data.results || [];
      const extractedCandidates = rows.filter((r) => r.success && r.candidate).map((r) => r.candidate);
      const failed = rows.filter((r) => !r.success);

      if (extractedCandidates.length > 0) {
        setCandidates((prev) => [...extractedCandidates, ...prev]);
      }
      if (failed.length > 0) {
        setUploadError(
          `Could not read ${failed.length} file${failed.length > 1 ? 's' : ''}: ` +
          failed.map((r) => `${r.fileName}${r.error ? ` (${r.error})` : ''}`).join(', ')
        );
      }
    } catch (err) {
      // Server unreachable: plain-text files can still be parsed in the browser.
      // PDFs are binary, so reading them as text would only produce garbage profiles.
      const message = err.response?.data?.error || err.message;
      const textFiles = files.filter((f) => /\.txt$/i.test(f.name) || f.type === 'text/plain');
      const skipped = files.length - textFiles.length;
      const newItems = [];
      for (const file of textFiles) {
        const text = await file.text().catch(() => '');
        if (text.trim()) newItems.push(parseCandidateLocally(text, file.name));
      }
      if (newItems.length) setCandidates((prev) => [...newItems, ...prev]);
      setUploadError(
        `Upload failed: ${message}.` +
        (newItems.length ? ` Parsed ${newItems.length} text file(s) locally (not saved, cannot be mailed).` : '') +
        (skipped ? ` ${skipped} PDF(s) need the server and were skipped.` : '')
      );
    } finally {
      setIsUploading(false);
    }
  };

  // Run Bulk Screening Evaluation (persists across navigation)
  const handleRunScreening = async () => {
    if (!jobDescription.trim() || candidates.length === 0) return;

    setIsScreening(true);
    setScreeningError(null);
    setScreeningProgress(15);
    setScreeningStepText('Ingesting candidate resume batch and target JD requirements...');

    try {
      setScreeningProgress(35);
      setScreeningStepText('Evaluating candidate qualifications with LLM semantic reasoning...');

      let jId = savedJobId;
      try {
        const jobRes = await api.post('/api/jobs', {
          title: jobTitle,
          description: jobDescription,
        });
        if (jobRes.data?.job?._id) {
          jId = jobRes.data.job._id;
          setSavedJobId(jId);
        }
      } catch (e) {
        console.warn('Job sync:', e.message);
      }

      setScreeningProgress(65);
      setScreeningStepText('Scoring technical depth, calculating strengths & identifying candidate gaps...');

      // Candidates already stored on the server are sent as IDs only (no resume text);
      // the rest (built-in samples, locally parsed files) are sent inline and saved on first run.
      const candidateIds = candidates.filter((c) => isStoredId(c._id)).map((c) => c._id);
      const inlineCandidates = candidates
        .filter((c) => !isStoredId(c._id))
        .map((c) => ({ ...c, rawText: (c.rawText || '').slice(0, 12000) }));
      let screeningData = null;

      try {
        const { data } = await api.post('/api/screening/run', {
          jobId: jId,
          candidateIds,
          candidates: inlineCandidates,
          jobDescription: jobDescription,
          blind: blindMode,
        });
        screeningData = data.results;

        // Swap inline candidates' temporary IDs for their stored IDs so the next run sends IDs only
        const storedIdFor = new Map(
          (screeningData || [])
            .filter((r) => r.candidate?.clientId && isStoredId(String(r.candidate._id)))
            .map((r) => [r.candidate.clientId, String(r.candidate._id)])
        );
        if (storedIdFor.size > 0) {
          setCandidates((prev) => prev.map((c) => (storedIdFor.has(c._id) ? { ...c, _id: storedIdFor.get(c._id) } : c)));
        }
      } catch (backendErr) {
        console.warn('Direct screening API fallback:', backendErr.message);
        setScreeningError(
          `AI scoring was unavailable (${backendErr.response?.data?.error || backendErr.message}). ` +
          'Scores below are offline keyword estimates.'
        );
      }

      setScreeningProgress(90);
      setScreeningStepText('Formulating recruiter justifications and sorting ranked shortlist...');

      const TECH_CATALOG = [
        'React', 'TypeScript', 'JavaScript', 'Node.js', 'Express', 'Next.js', 'Vue', 'Angular',
        'Python', 'PyTorch', 'TensorFlow', 'FastAPI', 'Django', 'Flask', 'LangChain', 'RAG',
        'Transformers', 'Vector DB', 'Pinecone', 'Chroma', 'Kubernetes', 'Docker', 'Terraform',
        'AWS', 'GCP', 'Azure', 'CI/CD', 'GitHub Actions', 'ArgoCD', 'Prometheus', 'Grafana',
        'PostgreSQL', 'MongoDB', 'MySQL', 'Redis', 'GraphQL', 'REST API', 'Figma', 'CSS',
        'HTML5', 'TailwindCSS', 'Microservices', 'System Design', 'Linux', 'Java', 'Spring Boot',
        'C++', 'C#', '.NET', 'Go', 'Golang', 'Rust'
      ];

      const finalResults = candidates.map((c) => {
        const backendMatch =
          screeningData?.find((sd) => sd.candidate?.clientId === c._id || String(sd.candidate?._id) === c._id) ||
          screeningData?.find((sd) => c.fileName && sd.candidate?.fileName === c.fileName);

        if (backendMatch && backendMatch.result && typeof backendMatch.result.score === 'number') {
          return {
            candidate: {
              ...c,
              ...(backendMatch.candidate || {}),
            },
            result: backendMatch.result,
          };
        }

        // Calibrated Client-Side Fallback Evaluation
        const jdLower = (jobTitle + ' ' + jobDescription).toLowerCase();
        const candFullText = (
          (c.name || '') + ' ' +
          (c.summary || '') + ' ' +
          (c.skills || []).join(' ') + ' ' +
          (c.experience || []).map((e) => `${e.role || ''} ${e.description || ''}`).join(' ') + ' ' +
          (c.rawText || '')
        ).toLowerCase();

        const requiredSkills = TECH_CATALOG.filter((tech) => {
          const pattern = new RegExp(`\\b${tech.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
          return pattern.test(jdLower);
        });

        const candSkills = c.skills || [];
        const matchedSkills = requiredSkills.filter((skill) => {
          const pattern = new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
          return pattern.test(candFullText) || candSkills.some((s) => s.toLowerCase() === skill.toLowerCase());
        });

        const missingSkills = requiredSkills.filter((skill) => !matchedSkills.includes(skill));

        const reqExpMatch = jdLower.match(/(\d+)\+?\s*(?:years|yrs)/i);
        const requiredYears = reqExpMatch ? parseInt(reqExpMatch[1], 10) : 3;
        const isSeniorRole = /senior|lead|principal|architect|staff/i.test(jdLower);

        let candidateYears = 0;
        if (Array.isArray(c.experience) && c.experience.length > 0) {
          for (const exp of c.experience) {
            const dur = (exp.duration || '').toLowerCase();
            const yrMatch = dur.match(/(\d+(?:\.\d+)?)\s*(?:yrs|years)/i);
            if (yrMatch) {
              candidateYears += parseFloat(yrMatch[1]);
            } else {
              const rangeMatch = dur.match(/(\d{4})\s*[–-]\s*(\d{4}|present)/i);
              if (rangeMatch) {
                const start = parseInt(rangeMatch[1], 10);
                const end = rangeMatch[2].toLowerCase() === 'present' ? new Date().getFullYear() : parseInt(rangeMatch[2], 10);
                candidateYears += Math.max(1, end - start);
              } else {
                candidateYears += 1.5;
              }
            }
          }
        } else if (/student|undergraduate|intern/i.test(candFullText)) {
          candidateYears = 0.5;
        } else if (/(\d+)\+?\s*(?:years|yrs)/i.test(candFullText)) {
          const match = candFullText.match(/(\d+)\+?\s*(?:years|yrs)/i);
          candidateYears = parseInt(match[1], 10);
        } else {
          candidateYears = 2.0;
        }

        const isJuniorCandidate = candidateYears < 2.0 || /junior|associate|intern|student/i.test(candFullText);

        const isAiJob = /\bai\b|\bml\b|machine learning|\bllm\b|\brag\b|pytorch|embeddings/i.test(jdLower);
        const isDevOpsJob = /devops|cloud|infrastructure|kubernetes|terraform|\bsre\b/i.test(jdLower);
        const isFullstackJob = /full-?stack|web application|frontend.*backend|backend.*frontend/i.test(jdLower);
        const isUiJob = /\bui\b|\bux\b|designer|figma|design system/i.test(jdLower);

        const hasAiSkills = /pytorch|tensorflow|\brag\b|langchain|\bllm\b|transformers|vector db|machine learning/i.test(candFullText);
        const hasDevOpsSkills = /kubernetes|terraform|docker|ci\/cd|argocd|prometheus|grafana|\baws\b|\bgcp\b|cloud/i.test(candFullText);
        const hasFullstackSkills = /(?:react|vue|angular|frontend).*(?:node|express|backend|api)|full-?stack/i.test(candFullText);
        const hasUiSkills = /figma|\bui\b|\bux\b|design system|responsive|css3|wcag/i.test(candFullText);

        let domainPenalty = 0;
        if (isAiJob && !hasAiSkills) domainPenalty += 3.5;
        if (isDevOpsJob && !hasDevOpsSkills) domainPenalty += 3.5;
        if (isFullstackJob && !hasFullstackSkills && !hasDevOpsSkills) domainPenalty += 2.0;
        if (isUiJob && !hasUiSkills) domainPenalty += 3.0;

        const totalRequired = Math.max(requiredSkills.length, 3);
        const skillRatio = matchedSkills.length / totalRequired;

        let score = (skillRatio * 6.0);

        if (candidateYears >= requiredYears) {
          score += 2.5;
        } else {
          const expRatio = candidateYears / Math.max(requiredYears, 1);
          score += (expRatio * 1.5);
        }

        if (isSeniorRole && isJuniorCandidate) {
          score -= 3.0;
        } else if (!isSeniorRole && !isJuniorCandidate) {
          score += 1.0;
        } else if (isSeniorRole && candidateYears >= requiredYears) {
          score += 1.5;
        }

        score -= domainPenalty;
        score = Math.max(1.0, Math.min(9.8, score));
        score = Math.round(score * 10) / 10;

        let verdict = 'Not Recommended';
        if (score >= 8.5) verdict = 'Strongly Recommended';
        else if (score >= 7.0) verdict = 'Recommended';
        else if (score >= 5.0) verdict = 'Maybe';
        else verdict = 'Not Recommended';

        const strengths = [];
        if (matchedSkills.length > 0) {
          strengths.push(`Direct demonstrated competency in core stack: ${matchedSkills.slice(0, 4).join(', ')}.`);
        }
        if (candidateYears >= requiredYears) {
          strengths.push(`Meets experience requirement with ${candidateYears.toFixed(1)}+ years of engineering practice.`);
        }
        if (c.experience?.[0]?.company) {
          strengths.push(`Proven delivery track record at ${c.experience[0].company} as ${c.experience[0].role || 'Engineer'}.`);
        }
        if (strengths.length === 0) {
          strengths.push('Foundational technical literacy in general engineering workflows.');
        }

        const gaps = [];
        if (missingSkills.length > 0) {
          gaps.push(`Missing key required technologies: ${missingSkills.slice(0, 4).join(', ')}.`);
        }
        if (candidateYears < requiredYears) {
          gaps.push(`Experience shortfall: Has approx ${candidateYears.toFixed(1)} years vs ${requiredYears}+ years required.`);
        }
        if (isSeniorRole && isJuniorCandidate) {
          gaps.push('Lacks required seniority and leadership track record for a senior role.');
        }
        if (gaps.length === 0) {
          gaps.push('Could provide additional benchmark performance metrics and quantified production impact.');
        }

        const matchPct = Math.round(skillRatio * 100);
        let justification = `${c.name || 'The candidate'} receives a fit score of ${score}/10 (${verdict}) for ${jobTitle}. `;
        if (score >= 8.5) {
          justification += `Demonstrates strong technical alignment with ${matchPct}% required stack coverage and appropriate seniority.`;
        } else if (score >= 7.0) {
          justification += `Solid baseline match with minor technology gaps that can be developed on the job.`;
        } else if (score >= 5.0) {
          justification += `Partial alignment but noticeable deficits in required technologies or seniority.`;
        } else {
          justification += `Fails to satisfy core technical requirements or experience thresholds for this role.`;
        }

        return {
          candidate: c,
          result: {
            score: Math.round(score),
            verdict,
            strengths,
            gaps,
            justification,
            fallback: true,
          },
        };
      });

      finalResults.sort((a, b) => (b.result?.score ?? 0) - (a.result?.score ?? 0));
      setResults(finalResults);
      setSelectedIds(new Set());
      refreshMailStatus(finalResults.map((r) => String(r.candidate._id)));

      const allCandidates = finalResults.map(r => r.candidate);
      const dupes = detectDuplicates(allCandidates);
      setDuplicateMap(dupes);

      setScreeningProgress(100);

      setTimeout(() => {
        document.getElementById('results-section')?.scrollIntoView({ behavior: 'smooth' });
      }, 300);
    } catch (err) {
      console.error('Screening error:', err);
      setScreeningError(err.message || 'An error occurred during evaluation.');
    } finally {
      setIsScreening(false);
    }
  };

  // Clear Database API call
  const clearDatabase = async () => {
    try {
      await api.delete('/api/candidates/clear-all');
    } catch (e) {
      console.warn('API database clear fallback:', e.message);
    }
    setCandidates([]);
    setResults(null);
    setDuplicateMap(new Map());
    setSavedJobId(null);
    setSelectedIds(new Set());
    setMailStatus({});
    setOsintReports({});
  };

  const value = {
    selectedPresetId,
    setSelectedPresetId,
    jobTitle,
    setJobTitle,
    jobDescription,
    setJobDescription,
    handlePresetSelect,
    candidates,
    setCandidates,
    isUploading,
    uploadError,
    handleFileUpload,
    isScreening,
    screeningProgress,
    screeningStepText,
    results,
    setResults,
    screeningError,
    handleRunScreening,
    blindMode,
    setBlindMode,
    verdictFilter,
    setVerdictFilter,
    minScore,
    setMinScore,
    searchQuery,
    setSearchQuery,
    duplicateMap,
    clearDatabase,
    selectedIds,
    setSelectedIds,
    toggleSelected,
    mailStatus,
    setMailStatus,
    refreshMailStatus,
    osintReports,
    setOsintReports,
  };

  return (
    <ScreeningContext.Provider value={value}>
      {children}
    </ScreeningContext.Provider>
  );
}

export function useScreening() {
  const context = useContext(ScreeningContext);
  if (!context) {
    throw new Error('useScreening must be used within a ScreeningProvider');
  }
  return context;
}
