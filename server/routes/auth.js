import express from 'express';
import User from '../models/User.js';

const router = express.Router();

/**
 * POST /auth/signup
 * Create an HR Recruiter account
 */
router.post('/signup', async (req, res) => {
  try {
    const { name, email, company } = req.body;
    if (!email || !name) {
      return res.status(400).json({ error: 'Name and email are required' });
    }

    let user = await User.findOne({ email: email.toLowerCase().trim() });

    if (!user) {
      user = await User.create({
        email: email.toLowerCase().trim(),
        name: name.trim(),
        role: 'recruiter',
        company: company || 'Enterprise HR',
        isTest: false,
      });
    } else {
      user.name = name.trim();
      user.role = 'recruiter';
      if (company) user.company = company;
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

    await new Promise((resolve, reject) =>
      req.session.save((err) => (err ? reject(err) : resolve()))
    );

    res.json({ user: req.session.user });
  } catch (err) {
    console.error('[auth] signup error:', err);
    res.status(500).json({ error: err.message || 'Signup failed' });
  }
});

/**
 * GET /auth/test-login
 * One-click demo login for HR Recruiter Lead
 */
router.get('/test-login', async (req, res) => {
  try {
    const email = 'recruiter.demo@resumescreener.dev';
    const name = 'HR Talent Lead (Demo)';

    let testUser = await User.findOne({ email });
    if (!testUser) {
      testUser = await User.create({
        isTest: true,
        email,
        name,
        role: 'recruiter',
        company: 'Unthinkable Solutions',
        avatar: null,
      });
    }

    req.session.user = {
      id: testUser._id.toString(),
      name: testUser.name,
      email: testUser.email,
      avatar: testUser.avatar,
      role: 'recruiter',
      company: testUser.company,
      isTest: true,
    };

    await new Promise((resolve, reject) =>
      req.session.save((err) => (err ? reject(err) : resolve()))
    );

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

