import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import session from 'express-session';
import MongoStore from 'connect-mongo';
import cron from 'node-cron';
import { connectDB } from './config/db.js';
import authRoutes from './routes/auth.js';
import candidateRoutes from './routes/candidates.js';
import jobRoutes from './routes/jobs.js';
import screeningRoutes from './routes/screening.js';
import historyRoutes from './routes/history.js';
import Candidate from './models/Candidate.js';

const app = express();

// ─── Database ──────────────────────────────────────────────────────────────
connectDB();

// ─── Middleware ─────────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-secret',
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({
    mongoUrl: process.env.MONGO_URI,
    collectionName: 'sessions',
    ttl: 7 * 24 * 60 * 60, // 7 days
  }),
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  },
}));

// ─── Routes ─────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

app.use('/auth', authRoutes);
app.use('/api/candidates', candidateRoutes);
app.use('/api/jobs', jobRoutes);
app.use('/api/screening', screeningRoutes);
app.use('/api/history', historyRoutes);

// ─── 404 ────────────────────────────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

// ─── Global error handler ───────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error('[error]', err.message);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

// ─── Cron Jobs ───────────────────────────────────────────────────────────────

// Keep Render from cold-starting (ping every 14 min in production)
if (process.env.NODE_ENV === 'production' && process.env.BACKEND_URL) {
  cron.schedule('*/14 * * * *', async () => {
    try {
      await fetch(`${process.env.BACKEND_URL}/health`);
      console.log('[cron] keep-alive ping sent');
    } catch (e) {
      console.warn('[cron] keep-alive failed:', e.message);
    }
  });
}

// Clean up anonymous candidate records older than 7 days (every night at 2am)
cron.schedule('0 2 * * *', async () => {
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
