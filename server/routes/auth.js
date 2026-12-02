import express from 'express';
import User from '../models/User.js';

const router = express.Router();

const saveSession = (req) =>
  new Promise((resolve, reject) => req.session.save((err) => (err ? reject(err) : resolve())));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * POST /auth/signup
 * Create (or update) an HR recruiter profile.
 *
 * There are no passwords, so an existing account may only be resumed from the browser that
 * created it (matching visitor ID) or a session already signed in to it. Otherwise anyone could
 * type a recruiter's email and read their candidates.
 */
router.post('/signup', async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 100);
    const email = String(req.body?.email || '').toLowerCase().trim().slice(0, 200);
    const company = String(req.body?.company || '').trim().slice(0, 120);
    if (!email || !name) {
      return res.status(400).json({ error: 'Name and email are required' });
    }
    if (!EMAIL_RE.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }

    let user = await User.findOne({ email });

    if (!user) {
      user = await User.create({
        email,
        name,
        role: 'recruiter',
        company: company || 'Enterprise HR',
        isTest: false,
        visitorId: req.session.visitorId,
      });
    } else {
      const ownsAccount =
        req.session.user?.id === user._id.toString() ||
        (user.visitorId && user.visitorId === req.session.visitorId);
      if (!ownsAccount) {
        return res.status(409).json({
          error: 'A recruiter profile with this email already exists. Open HRez in the browser where you created it.',
        });
      }
      user.name = name;
      user.role = 'recruiter';
      if (company) user.company = company;
      if (!user.visitorId) user.visitorId = req.session.visitorId;
      await user.save();
    }

    req.session.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      role: 'recruiter',
      company: user.company,
      isTest: user.isTest,
    };
    await saveSession(req);

    res.json({ user: req.session.user });
  } catch (err) {
    console.error('[auth] signup error:', err);
    res.status(500).json({ error: 'Signup failed' });
  }
});

/**
 * GET /auth/test-login
 * One-click demo profile. It keeps this browser's own visitor ID as the owner key, so demo
 * users never see (or mail) candidates uploaded by other visitors.
 */
router.get('/test-login', async (req, res) => {
  try {
    req.session.user = {
      id: req.session.visitorId,
      name: 'HR Talent Lead (Demo)',
      email: null,
      avatar: null,
      role: 'recruiter',
      company: 'HRez Demo Co.',
      isTest: true,
    };
    await saveSession(req);
    res.json({ user: req.session.user });
  } catch (err) {
    console.error('[auth] test-login error:', err);
    res.status(500).json({ error: 'Test login failed' });
  }
});

/**
 * GET /auth/me
 */
router.get('/me', (req, res) => {
  res.json({ user: req.session?.user ?? null });
});

/**
 * POST /auth/logout
 */
router.post('/logout', (req, res) => {
  // Only drop the account; keep the visitor session so the browser keeps its own data
  delete req.session.user;
  req.session.save((err) => {
    if (err) return res.status(500).json({ error: 'Logout failed' });
    res.json({ message: 'Logged out' });
  });
});

export default router;

