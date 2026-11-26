import mongoose from 'mongoose';
import { recordRequest } from '../services/visitorTracker.js';

export function isAdminSession(req) {
  return Boolean(req.session?.adminUntil && req.session.adminUntil > Date.now());
}

/**
 * Gives every browser a stable visitor ID stored in its session cookie.
 * `req.ownerId` is the owner key for all data the visitor creates: the signed-in account
 * if there is one (so existing account data keeps working), otherwise the visitor ID.
 * Must run after express-session.
 */
export function visitor(req, res, next) {
  if (!req.session) return next();

  if (!req.session.visitorId) {
    req.session.visitorId = new mongoose.Types.ObjectId().toString();
  }
  req.visitorId = req.session.visitorId;
  req.ownerId = req.session.user?.id || req.session.visitorId;

  // Don't count the site owner's own admin browsing as visitor traffic
  if (!isAdminSession(req)) {
    recordRequest(req.visitorId, {
      ip: req.ip,
      userAgent: (req.get('user-agent') || '').slice(0, 300),
    });
  }
  next();
}

/** Guard for routes that need an owner (always present once `visitor` has run). */
export function requireVisitor(req, res, next) {
  if (!req.ownerId) return res.status(401).json({ error: 'Session required. Please enable cookies.' });
  next();
}

export function requireAdmin(req, res, next) {
  if (!isAdminSession(req)) return res.status(401).json({ error: 'Admin authentication required' });
  next();
}
