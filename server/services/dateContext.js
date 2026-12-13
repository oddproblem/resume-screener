/**
 * Language models don't know today's date: they assume a year near the end of their training
 * data. Without this, a resume line like "Co-Founder, July 2025 - Oct 2026" read in Dec 2026
 * was flagged by the background-check summary as a date "in the future", and "2024 - Present"
 * could be counted as the wrong number of years. Every prompt that reasons about dates states
 * today's date with this block.
 */

/** "13 December 2026" (UTC calendar date). */
export function formatToday(now = new Date()) {
  return now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function dateContext(now = new Date()) {
  return `Today's date is ${formatToday(now)} (${now.toISOString().slice(0, 10)}). Use it as the current date:
- Any date on or before today is in the past, even if it is later than you would expect. Never call such a date "future", "upcoming", "impossible" or "inconsistent".
- "Present", "current" or "now" in a date range means up to today. Work out durations and years of experience against today.
- Only a date after today is in the future.`;
}
