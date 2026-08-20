import express from 'express';
import Candidate from '../models/Candidate.js';
import { upload } from '../middleware/upload.js';
import { extractText, isTextMeaningful } from '../services/pdfParser.js';
import { extractWithOCR } from '../services/ocrParser.js';
import { extractResumeData } from '../services/extractor.js';
import { uploadToGridFS } from '../config/gridfs.js';

const router = express.Router();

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
  const results = [];

  for (const file of req.files) {
    const result = { fileName: file.originalname };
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
        results.push(result);
        continue;
      }

      // ── 2. LLM extraction ──────────────────────────────────────────────────
      let extracted = {};
      let extractionFailed = false;
      try {
        extracted = await extractResumeData(rawText);
      } catch (llmErr) {
        console.error('[upload] LLM extraction failed:', llmErr.message);
        extractionFailed = true;
      }

      // ── 3. Versioning ──────────────────────────────────────────────────────
      let version = 1;
      let parentId = null;
      if (userId) {
        const prev = await Candidate.findOne({ userId, fileName: file.originalname }).sort({ version: -1 });
        if (prev) {
          version = prev.version + 1;
          parentId = prev._id;
        }
      }

      // ── 4. GridFS storage (logged-in users only) ───────────────────────────
      let fileId = null;
      if (userId) {
        try {
          fileId = await uploadToGridFS(file.buffer, file.originalname, { userId, version });
        } catch (gfsErr) {
          console.warn('[upload] GridFS upload failed:', gfsErr.message);
        }
      }

      // ── 5. Persist candidate record ────────────────────────────────────────
      const candidate = await Candidate.create({
        userId,
        fileId,
        fileName: file.originalname,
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

      result.success = true;
      result.candidate = candidate;
    } catch (err) {
      console.error(`[upload] Fatal error for ${file.originalname}:`, err);
      result.error = err.message;
    }

    results.push(result);
  }

  res.json({ results });
});

/** GET /api/candidates — list candidates belonging to current user/session */
router.get('/', async (req, res) => {
  try {
    const userId = req.session?.user?.id;
    if (!userId) return res.json({ candidates: [] });

    const candidates = await Candidate.find({ userId })
      .select('-rawText')
      .sort({ createdAt: -1 })
      .limit(100);

    res.json({ candidates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/candidates/:id */
router.get('/:id', async (req, res) => {
  try {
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

export default router;
