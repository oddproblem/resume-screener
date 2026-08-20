/**
 * OCR fallback for scanned / image-only PDFs.
 *
 * Pipeline:
 *   PDF buffer → pdfjs-dist renders pages to canvas → canvas → PNG buffer → Tesseract.js
 *
 * System requirements on Render (add to Build Command):
 *   apt-get install -y libcairo2-dev libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev
 * (These are needed by the `canvas` npm package to compile its native bindings.)
 */

import { createCanvas } from '@napi-rs/canvas';
import { createWorker } from 'tesseract.js';

/**
 * Lazy-load pdfjs-dist so the main server starts fast even if canvas is not built.
 */
async function getPdfjsLib() {
  const mod = await import('pdfjs-dist/legacy/build/pdf.mjs');
  return mod;
}

/**
 * Run OCR on every page of a PDF buffer and concatenate the text.
 * @param {Buffer} pdfBuffer
 * @returns {Promise<string>}
 */
export async function extractWithOCR(pdfBuffer) {
  const pdfjsLib = await getPdfjsLib();

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(pdfBuffer) });
  const pdf = await loadingTask.promise;

  const worker = await createWorker('eng', 1, {
    logger: () => {}, // silence progress logs
  });

  const pages = [];

  for (let i = 1; i <= pdf.numPages; i++) {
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
  }

  await worker.terminate();
  return pages.join('\n\n--- page break ---\n\n');
}
