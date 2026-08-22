import express from 'express';
import mongoose from 'mongoose';
import Candidate from '../models/Candidate.js';
import { upload } from '../middleware/upload.js';
import { extractText, isTextMeaningful } from '../services/pdfParser.js';
import { extractWithOCR } from '../services/ocrParser.js';
import { extractResumeData } from '../services/extractor.js';
import { uploadToGridFS } from '../config/gridfs.js';

import path from 'path';

import Job from '../models/Job.js';
import ScreeningResult from '../models/ScreeningResult.js';

const router = express.Router();

function sanitizeFileName(name) {
  if (!name) return 'resume.pdf';
  const clean = path.basename(name).replace(/[^a-zA-Z0-9._\- ]/g, '_').trim();
  return clean.length > 0 ? clean.slice(0, 120) : 'resume.pdf';
}

/**
 * POST /api/candidates/upload
 * Accepts up to 10 PDFs or .txt files.
 * 1. Extract text (pdf-parse → OCR fallback)
 * 2. LLM structured extraction (Gemini)
 * 3. Version bump if same filename was uploaded before by same user
 * 4. Store file in GridFS if user is logged in
 */
router.post('/upload', upload.array('resumes', 10), async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ error: 'No files uploaded' });
  }

  const userId = req.session?.user?.id ?? null;
  const results = await Promise.all(
    req.files.map(async (file) => {
      const originalName = sanitizeFileName(file.originalname);
      const result = { fileName: originalName };
      try {
        // ── 1. Text extraction ─────────────────────────────────────────────────
        let rawText = '';
        let ocrUsed = false;

        if (file.mimetype === 'text/plain' || file.originalname.endsWith('.txt')) {
          rawText = file.buffer.toString('utf-8');
        } else {
          try {
            const parsed = await extractText(file.buffer);
            rawText = parsed.text;
          } catch {
            rawText = '';
          }

          if (!isTextMeaningful(rawText)) {
            console.log(`[upload] Text not meaningful for ${file.originalname}, trying OCR…`);
            try {
              rawText = await extractWithOCR(file.buffer);
              ocrUsed = true;
            } catch (ocrErr) {
              console.warn('[upload] OCR failed:', ocrErr.message);
            }
          }
        }

        if (!rawText || rawText.trim().length < 50) {
          result.error = 'Could not extract readable text. The file may be empty or image-only without OCR support.';
          return result;
        }

        // ── 2. LLM extraction (distributed via Gemini pool) ───────────────────
        let extracted = {};
        let extractionFailed = false;
        try {
          extracted = await extractResumeData(rawText, originalName);
        } catch (llmErr) {
          console.error('[upload] LLM extraction failed:', llmErr.message);
          extractionFailed = true;
        }

        // ── 3. Versioning ──────────────────────────────────────────────────────
        let version = 1;
        let parentId = null;
        if (userId) {
          const prev = await Candidate.findOne({ userId, fileName: originalName }).sort({ version: -1 });
          if (prev) {
            version = prev.version + 1;
            parentId = prev._id;
          }
        }

        // ── 4. GridFS storage (logged-in users only) ───────────────────────────
        let fileId = null;
        if (userId) {
          try {
            fileId = await uploadToGridFS(file.buffer, originalName, { userId, version });
          } catch (gfsErr) {
            console.warn('[upload] GridFS upload failed:', gfsErr.message);
          }
        }

        // ── 5. Persist candidate record (logged-in users & demo HR only) ─────────
        let candidate = null;
        if (userId) {
          candidate = await Candidate.create({
            userId,
            fileId,
            fileName: originalName,
            rawText: rawText.slice(0, 12000),
            ocrUsed,
            extractionFailed,
            version,
            parentId,
            name: extracted.name ?? null,
            email: extracted.email ?? null,
            phone: extracted.phone ?? null,
            skills: extracted.skills ?? [],
            experience: extracted.experience ?? [],
            education: extracted.education ?? [],
            summary: extracted.summary ?? null,
          });
        } else {
          // In-memory candidate profile for non-logged in guest sessions (no DB storage)
          candidate = {
            _id: 'guest-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6),
            fileName: originalName,
            rawText: rawText.slice(0, 12000),
            ocrUsed,
            name: extracted.name ?? null,
            email: extracted.email ?? null,
            phone: extracted.phone ?? null,
            skills: extracted.skills ?? [],
            experience: extracted.experience ?? [],
            education: extracted.education ?? [],
            summary: extracted.summary ?? null,
          };
        }

        result.success = true;
        result.candidate = candidate;
      } catch (err) {
        console.error(`[upload] Fatal error for ${file.originalname}:`, err);
        result.error = err.message;
      }

      return result;
    })
  );

  res.json({ results });
});

/** GET /api/candidates — list candidates belonging to current user (logged-in / demo HR only) */
router.get('/', async (req, res) => {
  try {
    const userId = req.session?.user?.id;
    if (!userId) {
      return res.json({ candidates: [], requireLogin: true });
    }

    const candidates = await Candidate.find({ userId })
      .select('-rawText')
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({ candidates, requireLogin: false });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/candidates/:id */
router.get('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid candidate ID format' });
    }
    const candidate = await Candidate.findById(req.params.id).select('-rawText');
    if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
    res.json({ candidate });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** DELETE /api/candidates/:id */
router.delete('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid candidate ID format' });
    }
    const candidate = await Candidate.findById(req.params.id);
    if (!candidate) return res.status(404).json({ error: 'Not found' });

    const userId = req.session?.user?.id;
    if (candidate.userId && candidate.userId.toString() !== userId) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    await candidate.deleteOne();
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** DELETE /api/candidates/clear-all — Wipe all database collections */
router.delete('/clear-all', async (req, res) => {
  try {
    const userId = req.session?.user?.id;
    let candFilter = {};
    if (userId) {
      candFilter = { $or: [{ userId }, { userId: null }] };
    }

    const [cands, jobs, results] = await Promise.all([
      Candidate.deleteMany(candFilter),
      Job.deleteMany({}),
      ScreeningResult.deleteMany({}),
    ]);

    res.json({
      message: 'Database cleared successfully',
      deleted: {
        candidates: cands.deletedCount,
        jobs: jobs.deletedCount,
        screeningResults: results.deletedCount,
      },
    });
  } catch (err) {
    console.error('[clear-all] Error clearing database:', err);
    res.status(500).json({ error: err.message });
  }
});

export default router;
