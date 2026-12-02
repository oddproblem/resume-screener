import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import cron from 'node-cron';
import path from 'path';
import { fileURLToPath } from 'url';
import { connectDB } from './config/db.js';
import authRoutes from './routes/auth.js';
import candidateRoutes from './routes/candidates_routes.js';
import jobRoutes from './routes/jobs.js';
import screeningRoutes from './routes/screening.js';
import historyRoutes from './routes/history.js';
import adminRoutes from './routes/admin.js';
import visitRoutes from './routes/visit.js';
import mailRoutes from './routes/mail.js';
import osintRoutes from './routes/osint.js';
import Candidate from './models/Candidate.js';
import Visitor from './models/Visitor.js';
import { visitor } from './middleware/visitor.js';
import { deleteOwnerData } from './services/ownerData.js';

import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const app = express();

// Visitor sessions last 30 days of inactivity; their stored data is purged after the same period
const SESSION_TTL_DAYS = 30;
const DATA_RETENTION_DAYS = 30;

// Trust proxy for secure cross-origin session cookies behind reverse proxies (like Render/Heroku)
app.set('trust proxy', 1);

// ─── Security Headers & Middleware ──────────────────────────────────────────
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// ─── Database ──────────────────────────────────────────────────────────────
connectDB();

// Health check sits before sessions so keep-alive pings don't create visitor records
app.get('/health', (req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

// ─── Middleware ─────────────────────────────────────────────────────────────
const allowedOrigins = [
    'http://localhost:5173',
    'https://resume-screener-silk-zeta.vercel.app'
];
if (process.env.CLIENT_URL) {
    allowedOrigins.push(process.env.CLIENT_URL);
}

app.use(cors({
    origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
    },
    credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Backstop per-IP limit, applied before sessions so clearing cookies can't bypass it
app.use(['/api', '/auth'], rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    keyGenerator: (req) => ipKeyGenerator(req.ip),
    message: { error: 'Too many requests from this network, please slow down.' },
    standardHeaders: true,
    legacyHeaders: false,
}));

app.use(session({
    secret: process.env.SESSION_SECRET || 'dev-secret',
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
        mongoUrl: process.env.MONGO_URI,
        collectionName: 'sessions',
        ttl: SESSION_TTL_DAYS * 24 * 60 * 60,
        touchAfter: 60 * 60, // write unchanged sessions to Mongo at most once an hour
    }),
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
        maxAge: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
    },
    // Refresh session expiry on activity
    rolling: true,
}));

// Every browser gets a visitor ID in its session cookie (req.visitorId / req.ownerId)
app.use(visitor);

// ─── Per-visitor rate limiters ──────────────────────────────────────────────
const byVisitor = (req) => req.visitorId || ipKeyGenerator(req.ip);
const byIp = (req) => ipKeyGenerator(req.ip);

function limiter({ windowMs, limit, message, key = byVisitor }) {
    return rateLimit({
        windowMs,
        limit,
        keyGenerator: key,
        message: { error: message },
        standardHeaders: true,
        legacyHeaders: false,
    });
}

const apiLimiter = limiter({ windowMs: 60 * 1000, limit: 120, message: 'Too many requests, please try again later.' });
const authLimiter = limiter({ windowMs: 60 * 1000, limit: 30, message: 'Too many auth requests, please try again shortly.' });

// Endpoints that call the paid LLM: limited per visitor, plus a looser per-IP cap
const LLM_WINDOW = 10 * 60 * 1000;
const llmLimiters = [
    limiter({ windowMs: LLM_WINDOW, limit: 15, message: 'AI evaluation limit reached (15 per 10 minutes). Please wait a few minutes.' }),
    limiter({ windowMs: LLM_WINDOW, limit: 45, key: byIp, message: 'AI evaluation limit reached for this network. Please wait a few minutes.' }),
];
const uploadLimiters = [
    limiter({ windowMs: LLM_WINDOW, limit: 15, message: 'Upload limit reached (15 batches per 10 minutes). Please wait a few minutes.' }),
    limiter({ windowMs: LLM_WINDOW, limit: 45, key: byIp, message: 'Upload limit reached for this network. Please wait a few minutes.' }),
];

// Sending email and running OSINT checks hit third parties, so they get their own tighter caps
const mailLimiter = limiter({ windowMs: LLM_WINDOW, limit: 5, message: 'Mail send limit reached (5 batches per 10 minutes).' });
const osintLimiters = [
    limiter({ windowMs: LLM_WINDOW, limit: 10, message: 'Background check limit reached (10 per 10 minutes). Please wait a few minutes.' }),
    limiter({ windowMs: LLM_WINDOW, limit: 30, key: byIp, message: 'Background check limit reached for this network.' }),
];

// Login codes are emailed from the site's Gmail account, so cap how many addresses one network can spray
const otpRequestLimiter = limiter({ windowMs: LLM_WINDOW, limit: 10, key: byIp, message: 'Too many sign-in codes requested from this network. Please wait a few minutes.' });
const otpVerifyLimiter = limiter({ windowMs: LLM_WINDOW, limit: 30, key: byIp, message: 'Too many sign-in attempts. Please wait a few minutes.' });

app.use('/api/', apiLimiter);

// ─── Routes ─────────────────────────────────────────────────────────────────
app.use('/auth/otp/request', otpRequestLimiter);
app.use('/auth/otp/verify', otpVerifyLimiter);
app.use('/auth', authLimiter, authRoutes);
app.use('/api/visit', visitRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/candidates/upload', uploadLimiters);
app.use('/api/candidates', candidateRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/screening/run', llmLimiters);
app.use('/api/screening', screeningRoutes);
app.use(['/api/history/compare', '/api/history/compare-direct'], llmLimiters);
app.use('/api/history', historyRoutes);
app.use('/api/mail/send', mailLimiter);
app.use('/api/mail', mailRoutes);
app.use('/api/osint', (req, res, next) => (req.method === 'POST' ? osintLimiters[0](req, res, () => osintLimiters[1](req, res, next)) : next()));
app.use('/api/osint', osintRoutes);

// Serve client static build in production and fallback to index.html for SPA routes
if (process.env.NODE_ENV === 'production') {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    const clientDist = path.resolve(__dirname, '../client/dist');
    app.use(express.static(clientDist));
    app.get('*', (req, res) => {
        res.sendFile(path.join(clientDist, 'index.html'));
    });
}

// ─── 404 ────────────────────────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

// ─── Global error handler ───────────────────────────────────────────────────
app.use((err, req, res, _next) => {
    console.error('[error]', err);
    const isProduction = process.env.NODE_ENV === 'production';
    res.status(err.status || 500).json({
        error: isProduction ? 'An unexpected error occurred. Please try again.' : (err.message || 'Internal server error')
    });
});

// ─── Cron Jobs ───────────────────────────────────────────────────────────────

// Keep Render from cold-starting (ping every 14 min in production)
if (process.env.NODE_ENV === 'production' && process.env.BACKEND_URL) {
    cron.schedule('*/14 * * * *', async() => {
        try {
            await fetch(`${process.env.BACKEND_URL}/health`);
            console.log('[cron] keep-alive ping sent');
        } catch (e) {
            console.warn('[cron] keep-alive failed:', e.message);
        }
    });
}

// Nightly at 2am: purge data of visitors inactive for DATA_RETENTION_DAYS, and legacy ownerless records.
// Visitor documents themselves are kept so the admin panel still shows who visited.
cron.schedule('0 2 * * *', async() => {
    try {
        const cutoff = new Date(Date.now() - DATA_RETENTION_DAYS * 24 * 60 * 60 * 1000);
        const stale = await Visitor.find({ lastSeen: { $lt: cutoff }, dataPurgedAt: null }).select('_id').lean();
        let purged = 0;
        for (const v of stale) {
            const deleted = await deleteOwnerData(v._id);
            purged += deleted.candidates;
            await Visitor.updateOne({ _id: v._id }, { $set: { dataPurgedAt: new Date() } });
        }

        const legacyCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const { deletedCount } = await Candidate.deleteMany({ userId: null, createdAt: { $lt: legacyCutoff } });
        console.log(`[cron] purged data for ${stale.length} inactive visitors (${purged} candidates), ${deletedCount} ownerless candidates`);
    } catch (e) {
        console.error('[cron] cleanup error:', e.message);
    }
});

// ─── Start ───────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
