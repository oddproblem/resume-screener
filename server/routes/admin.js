import express from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import Visitor from '../models/Visitor.js';
import VisitLog from '../models/VisitLog.js';
import Candidate from '../models/Candidate.js';
import Job from '../models/Job.js';
import ScreeningResult from '../models/ScreeningResult.js';
import { requireAdmin, isAdminSession } from '../middleware/visitor.js';
import { deleteOwnerData } from '../services/ownerData.js';
import { flushActivity } from '../services/visitorTracker.js';

const router = express.Router();

const ADMIN_SESSION_MS = 2 * 60 * 60 * 1000; // admin access lasts 2 hours

// Brute-force protection: 5 password attempts per IP per 15 minutes
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  keyGenerator: (req) => ipKeyGenerator(req.ip),
  skipSuccessfulRequests: true,
  message: { error: 'Too many login attempts. Try again in 15 minutes.' },
  standardHeaders: true,
  legacyHeaders: false,
});

function passwordMatches(input) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || typeof input !== 'string') return false;
  // Compare fixed-length digests so timing doesn't leak length or content
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

router.get('/me', (req, res) => {
  res.json({ isAdmin: isAdminSession(req), configured: Boolean(process.env.ADMIN_PASSWORD) });
});

router.post('/login', loginLimiter, (req, res, next) => {
  if (!process.env.ADMIN_PASSWORD) {
    return res.status(503).json({ error: 'Admin panel is not configured (ADMIN_PASSWORD missing).' });
  }
  if (!passwordMatches(req.body?.password)) {
    return res.status(401).json({ error: 'Incorrect password' });
  }

  // New session ID on privilege change (prevents session fixation); keep visitor identity
  const { visitorId, user } = req.session;
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.visitorId = visitorId;
    if (user) req.session.user = user;
    req.session.adminUntil = Date.now() + ADMIN_SESSION_MS;
    req.session.save((saveErr) => {
      if (saveErr) return next(saveErr);
      res.json({ isAdmin: true });
    });
  });
});

router.post('/logout', (req, res) => {
  delete req.session.adminUntil;
  res.json({ isAdmin: false });
});

router.use(requireAdmin);

/** GET /api/admin/stats — totals plus recent visitors and page views */
router.get('/stats', async (req, res) => {
  try {
    await flushActivity(); // include activity from the last few seconds

    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const limit = Math.min(parseInt(req.query.limit, 10) || 100, 500);

    const [
      totalVisitors, active24h, active7d, pageViewAgg,
      candidates, jobs, screeningResults, visitors, recentVisits,
    ] = await Promise.all([
      Visitor.countDocuments(),
      Visitor.countDocuments({ lastSeen: { $gte: new Date(now - day) } }),
      Visitor.countDocuments({ lastSeen: { $gte: new Date(now - 7 * day) } }),
      Visitor.aggregate([{ $group: { _id: null, pageViews: { $sum: '$pageViews' }, uploads: { $sum: '$uploads' }, screenings: { $sum: '$screenings' } } }]),
      Candidate.estimatedDocumentCount(),
      Job.estimatedDocumentCount(),
      ScreeningResult.estimatedDocumentCount(),
      Visitor.find().sort({ lastSeen: -1 }).limit(limit).lean(),
      VisitLog.find().sort({ at: -1 }).limit(limit).lean(),
    ]);

    const totals = pageViewAgg[0] || { pageViews: 0, uploads: 0, screenings: 0 };

    res.json({
      summary: {
        totalVisitors,
        active24h,
        active7d,
        pageViews: totals.pageViews,
        uploads: totals.uploads,
        screenings: totals.screenings,
        candidates,
        jobs,
        screeningResults,
      },
      visitors,
      recentVisits,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** DELETE /api/admin/visitors/:id/data — wipe one visitor's stored candidates, jobs and results */
router.delete('/visitors/:id/data', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid visitor ID' });
    }
    const deleted = await deleteOwnerData(req.params.id);
    await Visitor.updateOne({ _id: req.params.id }, { $set: { dataPurgedAt: new Date() } });
    res.json({ deleted });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
