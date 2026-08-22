import express from 'express';
import mongoose from 'mongoose';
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
    const { jobId, candidateIds, candidates: rawCandidates, jobDescription: rawJd } = req.body;

    let jobDescription = rawJd || '';
    let jobTitle = 'Target Role';

    if (jobId && mongoose.isValidObjectId(jobId)) {
      const job = await Job.findById(jobId);
      if (job) {
        jobDescription = job.description;
        jobTitle = job.title;
      }
    }

    if (!jobDescription && !jobId) {
      return res.status(400).json({ error: 'Job description or valid jobId is required' });
    }

    let candidatesList = [];

    // 1. If client provided candidates array directly
    if (Array.isArray(rawCandidates) && rawCandidates.length > 0) {
      candidatesList = rawCandidates;
    } 
    // 2. Query candidates by ID from DB
    else if (Array.isArray(candidateIds) && candidateIds.length > 0) {
      const validCandidateIds = candidateIds.filter(id => mongoose.isValidObjectId(id));
      if (validCandidateIds.length > 0) {
        candidatesList = await Candidate.find({ _id: { $in: validCandidateIds } }).select('-rawText');
      }
    }

    if (candidatesList.length === 0) {
      return res.status(400).json({ error: 'No candidates provided for evaluation' });
    }

    // Evaluate candidates concurrently across the round-robin Gemini API key pool
    const results = await Promise.all(
      candidatesList.map(async (candidate) => {
        try {
          const profile = {
            name: candidate.name,
            skills: candidate.skills,
            experience: candidate.experience,
            education: candidate.education,
            summary: candidate.summary,
            // Include raw resume text as fallback context so Gemini can score even if structured fields are empty
            resumeText: candidate.rawText
              ? candidate.rawText.slice(0, 4000)
              : undefined,
          };

          const scored = await scoreCandidate(jobDescription, profile);

          // Persist candidate to MongoDB (logged-in users & demo HR only)
          const sessionUserId = req.session?.user?.id || null;
          let candDocId = candidate._id;

          if (sessionUserId) {
            if (!candDocId || !mongoose.isValidObjectId(candDocId)) {
              try {
                const existing = await Candidate.findOne({
                  userId: sessionUserId,
                  fileName: candidate.fileName || candidate.name,
                });
                if (existing) {
                  candDocId = existing._id;
                } else {
                  const created = await Candidate.create({
                    userId: sessionUserId,
                    fileName: candidate.fileName || `${candidate.name || 'Candidate'}.pdf`,
                    name: candidate.name || 'Candidate',
                    email: candidate.email || null,
                    phone: candidate.phone || null,
                    skills: candidate.skills || [],
                    experience: candidate.experience || [],
                    education: candidate.education || [],
                    summary: candidate.summary || null,
                    rawText: candidate.rawText || '',
                    version: 1,
                  });
                  candDocId = created._id;
                }
              } catch (persistErr) {
                console.warn('[screening] Candidate auto-persist note:', persistErr.message);
              }
            }

            // Upsert screening result in MongoDB
            if (jobId && mongoose.isValidObjectId(jobId) && candDocId && mongoose.isValidObjectId(candDocId)) {
              await ScreeningResult.findOneAndUpdate(
                { candidateId: candDocId, jobId: jobId },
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
          }

          return {
            candidate: {
              _id: candDocId || candidate._id,
              name: candidate.name,
              email: candidate.email,
              phone: candidate.phone,
              fileName: candidate.fileName,
              skills: candidate.skills,
              experience: candidate.experience,
              education: candidate.education,
              summary: candidate.summary,
              ocrUsed: candidate.ocrUsed,
            },
            result: scored,
          };
        } catch (err) {
          console.error(`[screening] Failed for ${candidate.fileName || candidate.name}:`, err.message);
          return {
            candidate: { _id: candidate._id, name: candidate.name, fileName: candidate.fileName },
            error: err.message,
          };
        }
      })
    );

    // Sort highest score first
    results.sort((a, b) => (b.result?.score ?? 0) - (a.result?.score ?? 0));

    res.json({ results, jobId, jobTitle });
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
