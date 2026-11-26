import express from 'express';
import VisitLog from '../models/VisitLog.js';
import { bumpVisitor } from '../services/visitorTracker.js';
import { isAdminSession } from '../middleware/visitor.js';

const router = express.Router();

/**
 * POST /api/visit  Body: { path, referrer }
 * Called by the client on every route change to log a page view.
 */
router.post('/', async (req, res) => {
  try {
    if (isAdminSession(req)) return res.json({ ok: true, skipped: 'admin' });

    const path = typeof req.body?.path === 'string' ? req.body.path.slice(0, 200) : '/';
    const referrer = typeof req.body?.referrer === 'string' && req.body.referrer
      ? req.body.referrer.slice(0, 300)
      : null;

    await VisitLog.create({
      visitorId: req.visitorId,
      path,
      referrer,
      ip: req.ip,
      userAgent: (req.get('user-agent') || '').slice(0, 300),
    });
    bumpVisitor(req.visitorId, 'pageViews', 1, { lastPath: path });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
