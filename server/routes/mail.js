import express from 'express';
import mongoose from 'mongoose';
import Candidate from '../models/Candidate.js';
import MailLog from '../models/MailLog.js';
import { requireVisitor } from '../middleware/visitor.js';
import { DEFAULT_TEMPLATES, fillTemplate, mailConfig, recipientProblem, sendCandidateEmail } from '../services/mailer.js';

const router = express.Router();
router.use(requireVisitor);

const MAX_RECIPIENTS_PER_SEND = 100;
const DAY_MS = 24 * 60 * 60 * 1000;
const SEND_CONCURRENCY = 2;

const str = (v, max) => String(v ?? '').trim().slice(0, max);
const validIds = (ids) => (Array.isArray(ids) ? ids.map(String).filter((id) => mongoose.isValidObjectId(id)) : []);

/** True only for accounts that proved their email with a one-time code (not guests or the demo). */
const hasVerifiedEmail = (req) => Boolean(req.session?.user && !req.session.user.isTest && req.session.user.email);

async function sentInLastDay(ownerId) {
  return MailLog.countDocuments({ ownerId, status: 'sent', createdAt: { $gte: new Date(Date.now() - DAY_MS) } });
}

/** Most recent mail per candidate, for "already mailed" badges. */
async function lastMailByCandidate(ownerId, candidateIds) {
  if (!candidateIds.length) return {};
  const rows = await MailLog.aggregate([
    { $match: { ownerId, candidateId: { $in: candidateIds.map((id) => new mongoose.Types.ObjectId(id)) } } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$candidateId', kind: { $first: '$kind' }, status: { $first: '$status' }, at: { $first: '$createdAt' } } },
  ]);
  return Object.fromEntries(rows.map((r) => [String(r._id), { kind: r.kind, status: r.status, at: r.at }]));
}

/** GET /api/mail/config — whether sending is set up, default templates and today's quota */
router.get('/config', async (req, res) => {
  try {
    const cfg = mailConfig();
    const sentToday = await sentInLastDay(req.ownerId);
    res.json({
      configured: cfg.configured,
      dailyLimit: cfg.dailyLimit,
      sentToday,
      remainingToday: Math.max(0, cfg.dailyLimit - sentToday),
      signedIn: hasVerifiedEmail(req),
      defaults: DEFAULT_TEMPLATES,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** POST /api/mail/status — { candidateIds } → { status: { [id]: { kind, status, at } } } */
router.post('/status', async (req, res) => {
  try {
    const ids = validIds(req.body?.candidateIds).slice(0, 200);
    res.json({ status: await lastMailByCandidate(req.ownerId, ids) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/mail/send
 * Body: { selectedIds, rejectedIds, role, company, senderName, replyTo?, templates: { selected, rejected } }
 * Recipient addresses always come from the stored candidate (extracted from the resume),
 * never from the request, and only for candidates this visitor owns.
 */
router.post('/send', async (req, res) => {
  try {
    // Guests and demo users can use everything else; sending real email needs a verified address
    if (!hasVerifiedEmail(req)) {
      return res.status(401).json({ error: 'Sign in with your email to send candidate emails.', code: 'LOGIN_REQUIRED' });
    }
    const cfg = mailConfig();
    if (!cfg.configured) {
      return res.status(503).json({ error: 'Email is not configured on the server. Set BREVO_API_KEY + MAIL_FROM_EMAIL (or GMAIL_USER + GMAIL_APP_PASSWORD) and restart.' });
    }

    const selectedIds = [...new Set(validIds(req.body?.selectedIds))];
    const selectedSet = new Set(selectedIds);
    const rejectedIds = [...new Set(validIds(req.body?.rejectedIds))].filter((id) => !selectedSet.has(id));
    if (selectedIds.length + rejectedIds.length === 0) {
      return res.status(400).json({ error: 'No saved candidates to email.' });
    }
    if (selectedIds.length + rejectedIds.length > MAX_RECIPIENTS_PER_SEND) {
      return res.status(400).json({ error: `Too many recipients in one send (max ${MAX_RECIPIENTS_PER_SEND}).` });
    }

    const role = str(req.body?.role, 150) || 'the open role';
    const company = str(req.body?.company, 120) || 'our company';
    const senderName = str(req.body?.senderName, 100) || 'The Hiring Team';
    const replyTo = str(req.body?.replyTo, 200);
    if (replyTo && recipientProblem(replyTo) === 'Email address looks invalid') {
      return res.status(400).json({ error: 'Reply-to address looks invalid.' });
    }

    const templates = {};
    for (const kind of ['selected', 'rejected']) {
      const t = req.body?.templates?.[kind] || {};
      templates[kind] = {
        subject: str(t.subject, 200) || DEFAULT_TEMPLATES[kind].subject,
        body: str(t.body, 5000) || DEFAULT_TEMPLATES[kind].body,
      };
    }

    const candidates = await Candidate.find({ _id: { $in: [...selectedIds, ...rejectedIds] }, userId: req.ownerId })
      .select('name email fileName')
      .lean();
    const byId = new Map(candidates.map((c) => [String(c._id), c]));

    // Build the work list; anything we can't mail is reported as skipped
    const jobs = [];
    const results = [];
    for (const [kind, ids] of [['selected', selectedIds], ['rejected', rejectedIds]]) {
      for (const id of ids) {
        const c = byId.get(id);
        if (!c) {
          results.push({ candidateId: id, kind, status: 'skipped', reason: 'Candidate not found in your saved data' });
          continue;
        }
        const problem = recipientProblem(c.email);
        if (problem) {
          results.push({ candidateId: id, name: c.name, email: c.email, kind, status: 'skipped', reason: problem });
          continue;
        }
        jobs.push({ candidate: c, kind });
      }
    }

    const remaining = cfg.dailyLimit - (await sentInLastDay(req.ownerId));
    if (jobs.length > remaining) {
      return res.status(429).json({
        error: `Daily email limit reached: ${Math.max(0, remaining)} of ${cfg.dailyLimit} emails left in the last 24 hours, but this send needs ${jobs.length}.`,
      });
    }

    let cursor = 0;
    const worker = async () => {
      while (cursor < jobs.length) {
        const { candidate: c, kind } = jobs[cursor++];
        const vars = { name: c.name || 'there', role, company, sender: senderName };
        let outcome = { candidateId: String(c._id), name: c.name, email: c.email, kind, status: 'sent' };
        try {
          await sendCandidateEmail({
            to: c.email,
            subject: fillTemplate(templates[kind].subject, vars),
            bodyText: fillTemplate(templates[kind].body, vars),
            kind,
            company,
            senderName,
            replyTo,
          });
        } catch (err) {
          console.error(`[mail] send to candidate ${c._id} failed:`, err.message);
          const reason = err.responseCode === 535 ? 'Gmail rejected the login (check the App Password)' : 'Mail server error';
          outcome = { ...outcome, status: 'failed', reason };
        }
        results.push(outcome);
        await MailLog.create({
          ownerId: req.ownerId,
          candidateId: c._id,
          email: c.email,
          kind,
          jobTitle: role,
          status: outcome.status,
          error: outcome.reason || null,
        }).catch((e) => console.warn('[mail] log write failed:', e.message));
      }
    };
    await Promise.all(Array.from({ length: Math.min(SEND_CONCURRENCY, jobs.length) }, worker));

    const count = (s) => results.filter((r) => r.status === s).length;
    res.json({ results, summary: { sent: count('sent'), skipped: count('skipped'), failed: count('failed') } });
  } catch (err) {
    console.error('[mail] send error:', err);
    res.status(err.status || 500).json({ error: err.message });
  }
});

export default router;
