import express from 'express';
import mongoose from 'mongoose';
import Job from '../models/Job.js';
import Candidate from '../models/Candidate.js';
import ScreeningResult from '../models/ScreeningResult.js';
import { detectInjection } from '../services/injectionGuard.js';
import { scoreCandidate } from '../services/scorer.js';
import { requireVisitor } from '../middleware/visitor.js';
import { bumpVisitor } from '../services/visitorTracker.js';

const router = express.Router();

router.use(requireVisitor);

const MAX_CANDIDATES_PER_RUN = 100;

/** Find (or create) the stored copy of a candidate the client sent inline, e.g. a built-in sample. */
async function persistInlineCandidate(candidate, ownerId) {
  const fileName = String(candidate.fileName || `${candidate.name || 'Candidate'}.pdf`).slice(0, 120);
  const existing = await Candidate.findOne({ userId: ownerId, fileName })
    .sort({ version: -1 })
    .select('+rawText')
    .lean();
  if (existing) return existing;

  const created = await Candidate.create({
    userId: ownerId,
    fileName,
    name: candidate.name || 'Candidate',
    email: candidate.email || null,
    phone: candidate.phone || null,
    skills: Array.isArray(candidate.skills) ? candidate.skills : [],
    experience: Array.isArray(candidate.experience) ? candidate.experience : [],
    education: Array.isArray(candidate.education) ? candidate.education : [],
    summary: candidate.summary || null,
    rawText: String(candidate.rawText || '').slice(0, 12000),
    ocrUsed: Boolean(candidate.ocrUsed),
    version: 1,
  });
  return created.toObject();
}

/**
 * POST /api/screening/run
 * Body: { jobId, jobDescription, candidateIds: string[], candidates: object[], blind?: boolean }
 *   candidateIds — candidates already stored for this visitor (sent as IDs only, no resume text)
 *   candidates   — candidates not stored yet (e.g. built-in samples); saved on first run
 *
 * A score already saved for the same candidate + job is reused instead of calling the LLM again,
 * so re-running a batch only pays for new candidates. Response is sorted by score descending.
 *
 * blind: true scores every resume with identity signals removed (services/blind.js).
 * Blind scores are never read from or written to the cache, so the two modes never mix.
 */
router.post('/run', async (req, res) => {
  try {
    const { jobId, candidateIds, candidates: rawCandidates, jobDescription: rawJd } = req.body;
    const blind = req.body.blind === true;
    const ownerId = req.ownerId;

    let jobDescription = typeof rawJd === 'string' ? rawJd : '';
    let jobTitle = 'Target Role';

    let ownedJobId = null;
    if (jobId && mongoose.isValidObjectId(jobId)) {
      const job = await Job.findOne({ _id: jobId, userId: ownerId });
      if (job) {
        jobDescription = job.description;
        jobTitle = job.title;
        ownedJobId = job._id;
      }
    }

    if (!jobDescription.trim()) {
      return res.status(400).json({ error: 'Job description or valid jobId is required' });
    }

    // 1. Stored candidates, looked up by ID (only the visitor's own), including resume text
    const ids = Array.isArray(candidateIds) ? candidateIds.filter((id) => mongoose.isValidObjectId(id)) : [];
    const stored = ids.length
      ? await Candidate.find({ _id: { $in: ids }, userId: ownerId }).select('+rawText').lean()
      : [];
    const storedIds = new Set(stored.map((c) => String(c._id)));

    // 2. Candidates sent inline that aren't stored yet
    const inline = (Array.isArray(rawCandidates) ? rawCandidates : [])
      .filter((c) => c && typeof c === 'object' && !storedIds.has(String(c._id)));

    if (stored.length + inline.length === 0) {
      return res.status(400).json({ error: 'No candidates provided for evaluation' });
    }
    if (stored.length + inline.length > MAX_CANDIDATES_PER_RUN) {
      return res.status(400).json({ error: `Too many candidates in one run (max ${MAX_CANDIDATES_PER_RUN}).` });
    }

    const inlineDocs = await Promise.all(
      inline.map(async (c) => {
        try {
          const doc = await persistInlineCandidate(c, ownerId);
          return { doc, clientId: c._id };
        } catch (persistErr) {
          console.warn('[screening] Candidate auto-persist note:', persistErr.message);
          return { doc: { ...c, rawText: String(c.rawText || '').slice(0, 12000) }, clientId: c._id, unsaved: true };
        }
      })
    );

    const entries = [
      ...stored.map((doc) => ({ doc, clientId: String(doc._id) })),
      ...inlineDocs,
    ];

    // Previously saved scores for this job
    const cachedById = new Map();
    if (ownedJobId && !blind) {
      const savedIds = entries.filter((e) => !e.unsaved).map((e) => e.doc._id);
      const cached = await ScreeningResult.find({ jobId: ownedJobId, candidateId: { $in: savedIds } }).lean();
      for (const r of cached) cachedById.set(String(r.candidateId), r);
    }

    bumpVisitor(req.visitorId, 'screenings', 1);

    // LLM calls are throttled globally inside llmPool, so starting them together is safe
    const results = await Promise.all(
      entries.map(async ({ doc, clientId, unsaved }) => {
        const candidate = {
          _id: unsaved ? clientId : doc._id,
          clientId,
          name: doc.name,
          email: doc.email,
          phone: doc.phone,
          fileName: doc.fileName,
          skills: doc.skills,
          experience: doc.experience,
          education: doc.education,
          summary: doc.summary,
          ocrUsed: doc.ocrUsed,
        };

        try {
          // Scan the full resume (the scorer only sees the first 4,000 characters of raw text, and
          // hidden instructions are often appended at the end). Flags only; scores are untouched.
          const scan = detectInjection({ ...doc, resumeText: doc.rawText });
          const flag = scan.flagged ? { injection: scan } : {};

          const hit = !unsaved && cachedById.get(String(doc._id));
          if (hit) {
            const { score, verdict, strengths, gaps, justification } = hit;
            return { candidate, result: { score, verdict, strengths, gaps, justification, ...flag }, cached: true };
          }

          const scored = await scoreCandidate(jobDescription, {
            name: doc.name,
            skills: doc.skills,
            experience: doc.experience,
            education: doc.education,
            summary: doc.summary,
            // Raw resume text as extra context so the model can score even if structured fields are empty
            resumeText: doc.rawText ? doc.rawText.slice(0, 4000) : undefined,
          }, { blind });

          // Only real LLM scores are saved (and therefore reused on the next run)
          if (ownedJobId && !unsaved && !scored.fallback && !blind) {
            await ScreeningResult.findOneAndUpdate(
              { candidateId: doc._id, jobId: ownedJobId },
              {
                score: scored.score,
                verdict: scored.verdict,
                strengths: scored.strengths ?? [],
                gaps: scored.gaps ?? [],
                justification: scored.justification,
              },
              { upsert: true, new: true }
            );
          }

          return { candidate, result: { ...scored, ...flag } };
        } catch (err) {
          console.error(`[screening] Failed for ${doc.fileName || doc.name}:`, err.message);
          return { candidate, error: err.message };
        }
      })
    );

    // Sort highest score first
    results.sort((a, b) => (b.result?.score ?? 0) - (a.result?.score ?? 0));

    res.json({ results, jobId: ownedJobId, jobTitle, blind });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/screening/results/:jobId
 * Returns saved screening results for a job, sorted by score.
 */
router.get('/results/:jobId', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.jobId)) {
      return res.status(400).json({ error: 'Invalid job ID format' });
    }
    const job = await Job.exists({ _id: req.params.jobId, userId: req.ownerId });
    if (!job) return res.status(404).json({ error: 'Job not found' });

    const results = await ScreeningResult.find({ jobId: req.params.jobId })
      .populate('candidateId', 'name email fileName skills summary ocrUsed version')
      .sort({ score: -1 });

    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/screening/export-csv
 * Body: { results: Array, jobTitle: string }
 * Streams a CSV attachment with explicit headers.
 */
router.post('/export-csv', (req, res) => {
  try {
    const { results = [], jobTitle = 'Candidates' } = req.body;
    const clean = (val) => `"${String(val ?? '').replace(/"/g, '""').replace(/\r?\n|\r/g, ' ')}"`;

    const headers = [
      'Rank',
      'Candidate Name',
      'Email',
      'File Name',
      'Fit Score',
      'Verdict',
      'Key Strengths',
      'Identified Gaps',
      'Recruiter Justification',
      'Extracted Skills',
    ];

    const rows = results.map(({ candidate, result }, index) => [
      index + 1,
      clean(candidate?.name || candidate?.fileName),
      clean(candidate?.email || 'N/A'),
      clean(candidate?.fileName || ''),
      result?.score ?? 0,
      clean(result?.verdict || ''),
      clean((result?.strengths || []).join('; ')),
      clean((result?.gaps || []).join('; ')),
      clean(result?.justification || ''),
      clean((candidate?.skills || []).join('; ')),
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="candidate_shortlist.csv"');
    res.send(csvContent);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
