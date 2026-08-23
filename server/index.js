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
import Candidate from './models/Candidate.js';

import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

const app = express();

// Trust proxy for secure cross-origin session cookies behind reverse proxies (like Render/Heroku)
app.set('trust proxy', 1);

// ─── Security Headers & Middleware ──────────────────────────────────────────
app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// ─── Database ──────────────────────────────────────────────────────────────
connectDB();

// ─── Rate Limiters ──────────────────────────────────────────────────────────
const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 120,
    message: { error: 'Too many requests, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
});

const authLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 30,
    message: { error: 'Too many auth requests, please try again shortly.' },
});

const screeningLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 120,
    message: { error: 'AI evaluation rate limit reached. Please wait a moment before running more analyses.' },
});

const uploadLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 120,
    message: { error: 'Upload rate limit reached. Please slow down.' },
});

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
app.use('/api/', apiLimiter);

app.use(session({
    secret: process.env.SESSION_SECRET || 'dev-secret',
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
        mongoUrl: process.env.MONGO_URI,
        collectionName: 'sessions',
        // Keep sessions short-lived and persistent for ~10 minutes
        ttl: 10 * 60, // 10 minutes
    }),
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
        maxAge: 10 * 60 * 1000, // 10 minutes
    },
    // Refresh session expiry on activity
    rolling: true,
}));

// ─── Routes ─────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

app.use('/auth', authLimiter, authRoutes);
app.use('/api/candidates', uploadLimiter, candidateRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/screening', screeningLimiter, screeningRoutes);
app.use('/api/history', historyRoutes);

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

// Clean up anonymous candidate records older than 7 days (every night at 2am)
cron.schedule('0 2 * * *', async() => {
    try {
        const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const { deletedCount } = await Candidate.deleteMany({
            userId: null,
            createdAt: { $lt: cutoff },
        });
        console.log(`[cron] cleaned ${deletedCount} anonymous candidates`);
    } catch (e) {
        console.error('[cron] cleanup error:', e.message);
    }
});

// ─── Start ───────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));