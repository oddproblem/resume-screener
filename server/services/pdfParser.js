import pdfParse from 'pdf-parse';

/**
 * Extract raw text from a PDF buffer using pdf-parse.
 * @param {Buffer} buffer
 * @returns {{ text: string, pages: number }}
 */
export async function extractText(buffer) {
  const data = await pdfParse(buffer);
  return {
    text: data.text || '',
    pages: data.numpages,
  };
}

/**
 * Heuristic check: does the extracted text look like real readable content?
 * Catches blank PDFs, image-only PDFs with no text layer, and garbled encodings.
 * @param {string} text
 * @returns {boolean}
 */
export function isTextMeaningful(text) {
  if (!text || text.trim().length < 120) return false;
  const words = text.trim().split(/\s+/).filter((w) => /^[a-zA-Z]{2,}$/.test(w));
  return words.length > 20;
}
