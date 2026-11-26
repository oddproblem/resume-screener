/**
 * OCR fallback for scanned / image-only PDFs.
 *
 * Pipeline:
 *   PDF buffer → pdfjs-dist renders pages to canvas → canvas → PNG buffer → Tesseract.js
 *
 * One Tesseract worker is shared by all requests and OCR jobs run one at a time, so a batch of
 * scanned PDFs no longer starts up to 10 workers (~100 MB each) in parallel. The worker is
 * terminated after a period of inactivity, and recreated if a job fails.
 */

import { createRequire } from 'module';
import path from 'path';
import { createCanvas } from '@napi-rs/canvas';
import { createWorker } from 'tesseract.js';

// pdfjs needs its bundled font files to draw PDFs that use the standard 14 fonts without embedding them;
// without this, such pages render blank and OCR returns nothing.
const STANDARD_FONT_DATA_URL =
  path.join(path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')), 'standard_fonts') + path.sep;

// Resumes are rarely longer than this; later pages are skipped to bound OCR time.
const MAX_OCR_PAGES = Math.max(1, parseInt(process.env.OCR_MAX_PAGES, 10) || 5);
const WORKER_IDLE_MS = 5 * 60 * 1000;

/**
 * Lazy-load pdfjs-dist so the main server starts fast even if canvas is not built.
 */
async function getPdfjsLib() {
  const mod = await import('pdfjs-dist/legacy/build/pdf.mjs');
  return mod;
}

let workerPromise = null;
let idleTimer = null;
let queue = Promise.resolve();

function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, { logger: () => {} });
    workerPromise.catch(() => { workerPromise = null; });
  }
  return workerPromise;
}

async function terminateWorker() {
  const current = workerPromise;
  workerPromise = null;
  if (current) {
    try {
      await (await current).terminate();
    } catch {
      // worker already gone
    }
  }
}

function scheduleIdleShutdown() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(terminateWorker, WORKER_IDLE_MS);
  idleTimer.unref();
}

async function runOCR(pdfBuffer) {
  clearTimeout(idleTimer);
  const pdfjsLib = await getPdfjsLib();
  const pdf = await pdfjsLib.getDocument({
    data: new Uint8Array(pdfBuffer),
    standardFontDataUrl: STANDARD_FONT_DATA_URL,
  }).promise;

  try {
    const worker = await getWorker();
    const pages = [];
    const pageCount = Math.min(pdf.numPages, MAX_OCR_PAGES);

    for (let i = 1; i <= pageCount; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 2.0 }); // 2x scale → better OCR accuracy

      const canvas = createCanvas(viewport.width, viewport.height);
      const ctx = canvas.getContext('2d');

      await page.render({ canvasContext: ctx, viewport }).promise;

      const pngBuffer = canvas.toBuffer('image/png');
      const {
        data: { text },
      } = await worker.recognize(pngBuffer);

      pages.push(text);
      page.cleanup();
    }

    return pages.join('\n\n--- page break ---\n\n');
  } catch (err) {
    // A failed job may leave the worker in a bad state; start fresh next time
    await terminateWorker();
    throw err;
  } finally {
    await pdf.destroy();
    scheduleIdleShutdown();
  }
}

/**
 * Run OCR on the first MAX_OCR_PAGES pages of a PDF buffer and concatenate the text.
 * Calls are queued so only one OCR job runs at a time.
 * @param {Buffer} pdfBuffer
 * @returns {Promise<string>}
 */
export function extractWithOCR(pdfBuffer) {
  const job = queue.then(() => runOCR(pdfBuffer));
  queue = job.catch(() => {}); // keep the queue going after a failure
  return job;
}
