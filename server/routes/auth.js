import express from 'express';
import crypto from 'crypto';
import User from '../models/User.js';
import OtpCode from '../models/OtpCode.js';
import { mailConfig, sendOtpEmail } from '../services/mailer.js';
import { transferOwnerData } from '../services/ownerData.js';

const router = express.Router();

const saveSession = (req) =>
  new Promise((resolve, reject) => req.session.save((err) => (err ? reject(err) : resolve())));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const OTP_TTL_MS = 10 * 60 * 1000;   // a code is valid for 10 minutes
const OTP_RESEND_MS = 60 * 1000;     // at most one email per address per minute
const OTP_MAX_SENDS_PER_HOUR = 5;
const OTP_MAX_ATTEMPTS = 5;          // wrong guesses before the code is burned

const normEmail = (v) => String(v || '').toLowerCase().trim().slice(0, 200);

function hashCode(email, code) {
  return crypto
    .createHmac('sha256', process.env.SESSION_SECRET || 'dev-secret')
    .update(`${email}:${code}`)
    .digest('hex');
}

function sessionUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    avatar: user.avatar,
    role: 'recruiter',
    company: user.company,
    isTest: false,
  };
}

/**
 * POST /auth/otp/request  { email, name?, company? }
 * Emails a 6-digit login code. The same flow signs up new recruiters and signs in existing ones.
 */
router.post('/otp/request', async (req, res) => {
  try {
    const email = normEmail(req.body?.email);
    if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });

    const mailReady = mailConfig().configured;
    const devMode = process.env.NODE_ENV !== 'production';
    if (!mailReady && !devMode) {
      return res.status(503).json({ error: 'Email login is unavailable right now. Use the instant demo instead.' });
    }

    const now = Date.now();
    const existing = await OtpCode.findOne({ email });
    if (existing) {
      const wait = existing.lastSentAt.getTime() + OTP_RESEND_MS - now;
      if (wait > 0) {
        const secs = Math.ceil(wait / 1000);
        return res.status(429).json({ error: `Please wait ${secs}s before requesting another code.`, retryAfter: secs });
      }
    }
    const windowFresh = !existing || now - existing.windowStart.getTime() > 60 * 60 * 1000;
    const sendsInWindow = windowFresh ? 1 : existing.sendsInWindow + 1;
    if (sendsInWindow > OTP_MAX_SENDS_PER_HOUR) {
      return res.status(429).json({ error: 'Too many codes requested for this email. Try again in an hour.' });
    }

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    await OtpCode.findOneAndUpdate(
      { email },
      {
        email,
        codeHash: hashCode(email, code),
        expiresAt: new Date(now + OTP_TTL_MS),
        attempts: 0,
        lastSentAt: new Date(now),
        windowStart: windowFresh ? new Date(now) : existing.windowStart,
        sendsInWindow,
        name: String(req.body?.name || '').trim().slice(0, 100) || null,
        company: String(req.body?.company || '').trim().slice(0, 120) || null,
      },
      { upsert: true }
    );

    if (mailReady) {
      try {
        await sendOtpEmail(email, code);
      } catch (mailErr) {
        console.error('[auth] OTP email failed:', mailErr.message);
        // Let the user retry immediately instead of waiting out the resend timer
        await OtpCode.updateOne({ email }, { $set: { lastSentAt: new Date(0), expiresAt: new Date() } });
        return res.status(502).json({ error: 'Could not send the code email. Please try again.' });
      }
    } else {
      // Local development without Gmail credentials: print the code instead of emailing it
      console.log(`[auth] DEV login code for ${email}: ${code} (set BREVO_API_KEY or GMAIL_USER/GMAIL_APP_PASSWORD to email it)`);
    }

    res.json({ sent: true, expiresIn: OTP_TTL_MS / 1000, resendIn: OTP_RESEND_MS / 1000, devConsole: !mailReady });
  } catch (err) {
    console.error('[auth] otp request error:', err);
    res.status(500).json({ error: 'Could not send a login code.' });
  }
});

/**
 * POST /auth/otp/verify  { email, code }
 * Signs in, creating the account on first login. Data this browser created as a guest or demo
 * user moves into the account so nothing disappears on sign-in.
 */
router.post('/otp/verify', async (req, res, next) => {
  try {
    const email = normEmail(req.body?.email);
    const code = String(req.body?.code || '').replace(/\s+/g, '');
    if (!EMAIL_RE.test(email) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Enter the 6-digit code from the email.' });
    }

    const otp = await OtpCode.findOne({ email });
    if (!otp || otp.expiresAt.getTime() < Date.now()) {
      return res.status(400).json({ error: 'This code has expired or was already used. Request a new one.' });
    }
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({ error: 'Too many wrong attempts. Request a new code.' });
    }

    const a = Buffer.from(hashCode(email, code), 'hex');
    const b = Buffer.from(otp.codeHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      otp.attempts += 1;
      // Burn the code when attempts run out, but keep the doc so the send throttle still applies
      if (otp.attempts >= OTP_MAX_ATTEMPTS) otp.expiresAt = new Date();
      await otp.save();
      const left = OTP_MAX_ATTEMPTS - otp.attempts;
      return res.status(400).json({
        error: left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong attempts. Request a new code.',
      });
    }

    // Consume the code (expire rather than delete, so the hourly send cap survives)
    otp.expiresAt = new Date();
    await otp.save();

    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({
        email,
        name: otp.name || email.split('@')[0],
        company: otp.company || 'Enterprise HR',
        role: 'recruiter',
        isTest: false,
        visitorId: req.session.visitorId,
      });
    }

    // Guest data (and demo data, whose owner ID is the visitor ID) follows the visitor into the
    // account. Data from a *different* account this browser was signed in to stays with it.
    const { visitorId } = req.session;
    const previousOwner = req.session.user?.id || visitorId;
    let moved = null;
    if (previousOwner === visitorId && visitorId !== user._id.toString()) {
      moved = await transferOwnerData(visitorId, user._id.toString());
    }

    // New session ID on privilege change (prevents session fixation); keep the visitor identity
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.visitorId = visitorId;
      req.session.user = sessionUser(user);
      saveSession(req)
        .then(() => res.json({ user: req.session.user, moved }))
        .catch(next);
    });
  } catch (err) {
    console.error('[auth] otp verify error:', err);
    res.status(500).json({ error: 'Sign-in failed. Please try again.' });
  }
});

/**
 * PATCH /auth/profile  { name?, company? } — edit the signed-in account's display details
 */
router.patch('/profile', async (req, res) => {
  try {
    const current = req.session.user;
    if (!current || current.isTest) return res.status(401).json({ error: 'Sign in with email to edit your profile.' });
    const user = await User.findById(current.id);
    if (!user) return res.status(404).json({ error: 'Account not found' });
    const name = String(req.body?.name || '').trim().slice(0, 100);
    const company = String(req.body?.company || '').trim().slice(0, 120);
    if (name) user.name = name;
    if (company) user.company = company;
    await user.save();
    req.session.user = sessionUser(user);
    await saveSession(req);
    res.json({ user: req.session.user });
  } catch (err) {
    console.error('[auth] profile error:', err);
    res.status(500).json({ error: 'Could not update profile' });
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
  // Only drop the account; keep the visitor session so the browser keeps its own identity
  delete req.session.user;
  req.session.save((err) => {
    if (err) return res.status(500).json({ error: 'Logout failed' });
    res.json({ message: 'Logged out' });
  });
});

export default router;
