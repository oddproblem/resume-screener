import express from 'express';
import User from '../models/User.js';

const router = express.Router();

/**
 * POST /auth/signup
 * Create an account with chosen role (job_seeker or recruiter)
 */
router.post('/signup', async (req, res) => {
  try {
    const { name, email, role } = req.body;
    if (!email || !name) {
      return res.status(400).json({ error: 'Name and email are required' });
    }

    const assignedRole = role === 'recruiter' ? 'recruiter' : 'job_seeker';
    let user = await User.findOne({ email: email.toLowerCase().trim() });

    if (!user) {
      user = await User.create({
        email: email.toLowerCase().trim(),
        name: name.trim(),
        role: assignedRole,
        isTest: false,
      });
    } else {
      user.name = name.trim();
      user.role = assignedRole;
      await user.save();
    }

    req.session.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      role: user.role,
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
 * One-click demo login with role support (?role=recruiter or ?role=job_seeker)
 */
router.get('/test-login', async (req, res) => {
  try {
    const roleParam = req.query.role === 'recruiter' ? 'recruiter' : 'job_seeker';
    const email = roleParam === 'recruiter' ? 'recruiter.demo@resumescreener.dev' : 'seeker.demo@resumescreener.dev';
    const name = roleParam === 'recruiter' ? 'HR Talent Lead (Demo)' : 'Jordan Smith (Candidate Demo)';

    let testUser = await User.findOne({ email });
    if (!testUser) {
      testUser = await User.create({
        isTest: true,
        email,
        name,
        role: roleParam,
        avatar: null,
      });
    }

    req.session.user = {
      id: testUser._id.toString(),
      name: testUser.name,
      email: testUser.email,
      avatar: testUser.avatar,
      role: testUser.role,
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
 * PATCH /auth/role
 * Switch role between job_seeker and recruiter
 */
router.patch('/role', async (req, res) => {
  try {
    const { role } = req.body;
    if (!['job_seeker', 'recruiter'].includes(role)) {
      return res.status(400).json({ error: 'Role must be job_seeker or recruiter' });
    }

    if (req.session?.user) {
      req.session.user.role = role;
      if (req.session.user.id) {
        await User.findByIdAndUpdate(req.session.user.id, { role });
      }
      await new Promise((resolve, reject) =>
        req.session.save((err) => (err ? reject(err) : resolve()))
      );
      return res.json({ user: req.session.user });
    }

    // Guest role session
    req.session.user = {
      id: null,
      name: role === 'recruiter' ? 'Guest Recruiter' : 'Guest Job Seeker',
      email: null,
      role: role,
      isTest: true,
    };
    await new Promise((resolve, reject) =>
      req.session.save((err) => (err ? reject(err) : resolve()))
    );

    res.json({ user: req.session.user });
  } catch (err) {
    console.error('[auth] role switch error:', err);
    res.status(500).json({ error: 'Failed to switch role' });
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
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: 'Logout failed' });
    res.clearCookie('connect.sid');
    res.json({ message: 'Logged out' });
  });
});

export default router;
