import express from 'express';
import mongoose from 'mongoose';
import Job from '../models/Job.js';
import ScreeningResult from '../models/ScreeningResult.js';
import { requireVisitor } from '../middleware/visitor.js';

const router = express.Router();

router.use(requireVisitor);

/**
 * POST /api/jobs
 * Re-uses the visitor's existing job when title and description are unchanged,
 * so repeated screening runs don't create duplicate Job documents.
 */
router.post('/', async (req, res) => {
  try {
    const { title, description } = req.body;
    if (!title?.trim() || !description?.trim()) {
      return res.status(400).json({ error: 'title and description are required' });
    }
    const job = await Job.findOneAndUpdate(
      { userId: req.ownerId, title: title.trim(), description: description.trim() },
      { $setOnInsert: { userId: req.ownerId, title: title.trim(), description: description.trim() } },
      { upsert: true, new: true }
    );
    res.status(201).json({ job });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/jobs */
router.get('/', async (req, res) => {
  try {
    const jobs = await Job.find({ userId: req.ownerId }).sort({ createdAt: -1 }).limit(20);
    res.json({ jobs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/jobs/:id */
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid job ID format' });
    }
    const job = await Job.findOne({ _id: req.params.id, userId: req.ownerId });
    if (!job) return res.status(404).json({ error: 'Job not found' });
    res.json({ job });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** DELETE /api/jobs/:id — also removes that job's screening results */
router.delete('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid job ID format' });
    }
    const job = await Job.findOne({ _id: req.params.id, userId: req.ownerId });
    if (!job) return res.status(404).json({ error: 'Not found' });
    await ScreeningResult.deleteMany({ jobId: job._id });
    await job.deleteOne();
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
