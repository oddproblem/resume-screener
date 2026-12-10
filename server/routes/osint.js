import express from 'express';
import mongoose from 'mongoose';
import Candidate from '../models/Candidate.js';
import BackgroundCheck from '../models/BackgroundCheck.js';
import { requireVisitor } from '../middleware/visitor.js';
import { runBackgroundCheck } from '../services/osint.js';

const router = express.Router();
router.use(requireVisitor);

// One check per candidate at a time, so double-clicks don't run the whole pipeline twice
const inFlight = new Map();

/** GET /api/osint/:candidateId — the saved report, if any */
router.get('/:candidateId', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.candidateId)) return res.status(400).json({ error: 'Invalid candidate ID' });
    const doc = await BackgroundCheck.findOne({ candidateId: req.params.candidateId, ownerId: req.ownerId }).lean();
    res.json({ report: doc?.report || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/osint/:candidateId — run (or re-run) the background check.
 * Body must include { consent: true }: the recruiter confirms, for this run, that the candidate
 * was told about the check and agreed (India's DPDP Act 2023). Without it nothing is fetched.
 */
router.post('/:candidateId', async (req, res) => {
  try {
    const { candidateId } = req.params;
    if (req.body?.consent !== true) {
      return res.status(400).json({
        error: 'Candidate consent is required: confirm the candidate agreed to this background check.',
        consentRequired: true,
      });
    }
    if (!mongoose.isValidObjectId(candidateId)) {
      return res.status(400).json({ error: 'Save the candidate first (run screening) before a background check.' });
    }
    const candidate = await Candidate.findOne({ _id: candidateId, userId: req.ownerId }).select('+rawText').lean();
    if (!candidate) return res.status(404).json({ error: 'Candidate not found' });

    if (!inFlight.has(candidateId)) {
      inFlight.set(
        candidateId,
        runBackgroundCheck(candidate).finally(() => inFlight.delete(candidateId))
      );
    }
    const report = await inFlight.get(candidateId);

    await BackgroundCheck.findOneAndUpdate(
      { candidateId },
      { ownerId: req.ownerId, candidateId, report, consentConfirmedAt: new Date() },
      { upsert: true }
    );
    res.json({ report });
  } catch (err) {
    console.error('[osint] error:', err);
    res.status(500).json({ error: err.message });
  }
});

export default router;
