import express from 'express';
import Job from '../models/Job.js';
import Candidate from '../models/Candidate.js';
import ScreeningResult from '../models/ScreeningResult.js';
import { scoreCandidate } from '../services/scorer.js';

const router = express.Router();

/**
 * POST /api/screening/run
 * Body: { jobId: string, candidateIds: string[] }
 *
 * Scores each candidate against the job using Gemini.
 * Results are upserted (re-running replaces old scores).
 * Response is sorted by score descending.
 */
router.post('/run', async (req, res) => {
  try {
    const { jobId, candidateIds } = req.body;

    if (!jobId || !Array.isArray(candidateIds) || candidateIds.length === 0) {
      return res.status(400).json({ error: 'jobId and a non-empty candidateIds array are required' });
    }

    const [job, candidates] = await Promise.all([
      Job.findById(jobId),
      Candidate.find({ _id: { $in: candidateIds } }).select('-rawText'),
    ]);

    if (!job) return res.status(404).json({ error: 'Job not found' });
    if (candidates.length === 0) return res.status(404).json({ error: 'No candidates found' });

    const results = [];

    for (const candidate of candidates) {
      try {
        const profile = {
          name: candidate.name,
          skills: candidate.skills,
          experience: candidate.experience,
          education: candidate.education,
          summary: candidate.summary,
        };

        const scored = await scoreCandidate(job.description, profile);

        // Upsert — unique index on (candidateId, jobId)
        const result = await ScreeningResult.findOneAndUpdate(
          { candidateId: candidate._id, jobId: job._id },
          {
            score: scored.score,
            verdict: scored.verdict,
            strengths: scored.strengths ?? [],
            gaps: scored.gaps ?? [],
            justification: scored.justification,
          },
          { upsert: true, new: true }
        );

        results.push({
          candidate: {
            _id: candidate._id,
            name: candidate.name,
            email: candidate.email,
            fileName: candidate.fileName,
            skills: candidate.skills,
            summary: candidate.summary,
            ocrUsed: candidate.ocrUsed,
          },
          result,
        });
      } catch (err) {
        console.error(`[screening] Failed for ${candidate.fileName}:`, err.message);
        results.push({
          candidate: { _id: candidate._id, name: candidate.name, fileName: candidate.fileName },
          error: err.message,
        });
      }
    }

    // Sort highest score first
    results.sort((a, b) => (b.result?.score ?? 0) - (a.result?.score ?? 0));

    res.json({ results, jobId, jobTitle: job.title });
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
    const results = await ScreeningResult.find({ jobId: req.params.jobId })
      .populate('candidateId', 'name email fileName skills summary ocrUsed version')
      .sort({ score: -1 });

    res.json({ results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
