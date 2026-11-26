import express from 'express';
import mongoose from 'mongoose';
import Candidate from '../models/Candidate.js';
import { upload } from '../middleware/upload.js';
import { extractText, isTextMeaningful } from '../services/pdfParser.js';
import { extractWithOCR } from '../services/ocrParser.js';
import { extractResumeData } from '../services/extractor.js';
import { uploadToGridFS } from '../config/gridfs.js';
import path from 'path';
import { requireVisitor } from '../middleware/visitor.js';
import { deleteCandidateCascade, deleteOwnerData } from '../services/ownerData.js';
import { bumpVisitor } from '../services/visitorTracker.js';

const router = express.Router();

router.use(requireVisitor);

function sanitizeFileName(name) {
    if (!name) return 'resume.pdf';
    const clean = path.basename(name).replace(/[^a-zA-Z0-9._\- ]/g, '_').trim();
    return clean.length > 0 ? clean.slice(0, 120) : 'resume.pdf';
}

router.post('/upload', upload.array('resumes', 10), async(req, res) => {
    try {
        if (!req.files || req.files.length === 0) return res.status(400).json({ error: 'No files uploaded' });
        const userId = req.ownerId;
        bumpVisitor(req.visitorId, 'uploads', req.files.length);

        const results = await Promise.all(
            req.files.map(async(file) => {
                const originalName = sanitizeFileName(file.originalname);
                const result = { fileName: originalName };
                try {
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
                            try {
                                rawText = await extractWithOCR(file.buffer);
                                ocrUsed = true;
                            } catch (ocrErr) {
                                console.warn('[upload] OCR failed:', ocrErr.message);
                            }
                        }
                    }
                    if (!rawText || rawText.trim().length < 50) {
                        result.error = 'Could not extract readable text.';
                        return result;
                    }

                    let extracted = {};
                    try { extracted = await extractResumeData(rawText, originalName); } catch (e) { console.error(e); }

                    let version = 1;
                    let parentId = null;
                    if (userId) {
                        const prev = await Candidate.findOne({ userId, fileName: originalName }).sort({ version: -1 });
                        if (prev) { version = prev.version + 1;
                            parentId = prev._id; }
                    }

                    let fileId = null;
                    if (userId) {
                        try { fileId = await uploadToGridFS(file.buffer, originalName, { userId, version }); } catch (gfsErr) { console.warn(gfsErr.message); }
                    }

                    let candidate = null;
                    if (userId) {
                        candidate = await Candidate.create({
                            userId,
                            fileId,
                            fileName: originalName,
                            rawText: rawText.slice(0, 12000),
                            ocrUsed,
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
                        candidate = {
                            _id: 'guest-' + Date.now(),
                            fileName: originalName,
                            rawText: rawText.slice(0, 12000),
                            ocrUsed,
                            name: extracted.name ?? null,
                            email: extracted.email ?? null,
                            phone: extracted.phone ?? null,
                            skills: extracted.skills ?? [],
                            experience: extracted.experience ?? [],
                            education: extracted.education ?? [],
                            summary: extracted.summary ?? null
                        };
                    }

                    result.success = true;
                    result.candidate = candidate;
                } catch (err) { console.error(err);
                    result.error = err.message; }
                return result;
            })
        );

        res.json({ results });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get('/', async(req, res) => {
    try {
        const candidates = await Candidate.find({ userId: req.ownerId }).select('-rawText').sort({ createdAt: -1 }).limit(100);
        res.json({ candidates, requireLogin: false });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

/** DELETE /api/candidates/clear-all — deletes only the current visitor's own data */
router.delete('/clear-all', async(req, res) => {
    try {
        const deleted = await deleteOwnerData(req.ownerId);
        res.json({ message: 'Your data was cleared successfully', deleted });
    } catch (err) { console.error(err);
        res.status(500).json({ error: err.message }); }
});

router.get('/:id', async(req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid candidate ID format' });
        const candidate = await Candidate.findOne({ _id: req.params.id, userId: req.ownerId }).select('-rawText');
        if (!candidate) return res.status(404).json({ error: 'Candidate not found' });
        res.json({ candidate });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', async(req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid candidate ID format' });
        const candidate = await Candidate.findOne({ _id: req.params.id, userId: req.ownerId }).select('_id fileId');
        if (!candidate) return res.status(404).json({ error: 'Not found' });
        await deleteCandidateCascade(candidate);
        res.json({ message: 'Deleted' });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

export default router;