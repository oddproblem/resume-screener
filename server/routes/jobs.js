import express from 'express';
import mongoose from 'mongoose';
import Job from '../models/Job.js';

const router = express.Router();

/** POST /api/jobs */
router.post('/', async (req, res) => {
  try {
    const { title, description } = req.body;
    if (!title?.trim() || !description?.trim()) {
      return res.status(400).json({ error: 'title and description are required' });
    }
    const job = await Job.create({
      userId: req.session?.user?.id ?? null,
      title: title.trim(),
      description: description.trim(),
    });
    res.status(201).json({ job });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/jobs */
router.get('/', async (req, res) => {
  try {
    const userId = req.session?.user?.id;
    const filter = userId ? { $or: [{ userId }, { userId: null }] } : { userId: null };
    const jobs = await Job.find(filter).sort({ createdAt: -1 }).limit(20);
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
    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ error: 'Job not found' });
    res.json({ job });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** DELETE /api/jobs/:id */
router.delete('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid job ID format' });
    }
    const job = await Job.findById(req.params.id);
    if (!job) return res.status(404).json({ error: 'Not found' });
    const userId = req.session?.user?.id;
    if (job.userId && job.userId.toString() !== userId) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    await job.deleteOne();
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
