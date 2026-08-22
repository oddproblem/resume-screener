import express from 'express';
import mongoose from 'mongoose';
import Candidate from '../models/Candidate.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { compareResumeVersions } from '../services/scorer.js';

const router = express.Router();

/**
 * POST /api/history/compare-direct
 * Compares two arbitrary resume JSON profiles or strings using Gemini.
 * Evaluates candidate career progression and version diff.
 */

router.post('/compare-direct', async (req, res) => {
  try {
    const { versionA, versionB } = req.body;
    if (!versionA || !versionB) {
      return res.status(400).json({ error: 'Both versionA and versionB are required' });
    }

    const comparison = await compareResumeVersions(versionA, versionB);
    res.json({ comparison });
  } catch (err) {
    console.error('[compare-direct] error:', err);
    res.status(500).json({ error: err.message });
  }
});

// All subsequent history routes require a logged-in session
router.use(requireAuth);

/**
 * GET /api/history
 * All resumes uploaded by the current user, grouped by filename.
 */
router.get('/', async (req, res) => {
  try {
    const candidates = await Candidate.find({ userId: req.session.user.id })
      .select('-rawText')
      .sort({ fileName: 1, version: 1 });

    const grouped = candidates.reduce((acc, c) => {
      if (!acc[c.fileName]) acc[c.fileName] = [];
      acc[c.fileName].push(c);
      return acc;
    }, {});

    res.json({ history: grouped });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/history/:candidateId/versions
 */
router.get('/:candidateId/versions', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.candidateId)) {
      return res.status(400).json({ error: 'Invalid candidate ID format' });
    }
    const base = await Candidate.findOne({
      _id: req.params.candidateId,
      userId: req.session.user.id,
    });
    if (!base) return res.status(404).json({ error: 'Not found' });

    const versions = await Candidate.find({
      userId: req.session.user.id,
      fileName: base.fileName,
    })
      .select('-rawText')
      .sort({ version: 1 });

    res.json({ versions, fileName: base.fileName });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/history/compare
 */
router.post('/compare', async (req, res) => {
  try {
    const { versionAId, versionBId } = req.body;
    if (!versionAId || !versionBId) {
      return res.status(400).json({ error: 'Both versionAId and versionBId are required' });
    }

    if (!mongoose.isValidObjectId(versionAId) || !mongoose.isValidObjectId(versionBId)) {
      return res.status(400).json({ error: 'Invalid version ID format' });
    }

    const [vA, vB] = await Promise.all([
      Candidate.findOne({ _id: versionAId, userId: req.session.user.id }),
      Candidate.findOne({ _id: versionBId, userId: req.session.user.id }),
    ]);

    if (!vA || !vB) return res.status(404).json({ error: 'One or both versions not found' });

    const toProfile = (c) => ({
      name: c.name,
      skills: c.skills,
      experience: c.experience,
      education: c.education,
      summary: c.summary,
    });

    const comparison = await compareResumeVersions(toProfile(vA), toProfile(vB));

    res.json({
      comparison,
      versionA: { ...vA.toObject(), rawText: undefined },
      versionB: { ...vB.toObject(), rawText: undefined },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
