/**
 * Batches visitor activity in memory and writes it to MongoDB every 15 seconds,
 * so tracking costs one bulk write per interval instead of one write per request.
 * Up to 15 seconds of counters can be lost if the process crashes; that is acceptable for analytics.
 */
import mongoose from 'mongoose';
import Visitor from '../models/Visitor.js';

const FLUSH_INTERVAL_MS = 15_000;
const pending = new Map();

function entryFor(visitorId) {
  let entry = pending.get(visitorId);
  if (!entry) {
    entry = { inc: {}, set: {}, firstSeen: new Date() };
    pending.set(visitorId, entry);
  }
  return entry;
}

/** Record a request: refreshes lastSeen/ip/userAgent and increments requestCount. */
export function recordRequest(visitorId, { ip, userAgent }) {
  const entry = entryFor(visitorId);
  entry.set.ip = ip || null;
  entry.set.userAgent = userAgent || null;
  entry.set.lastSeen = new Date();
  entry.inc.requestCount = (entry.inc.requestCount || 0) + 1;
}

/** Increment a counter field (pageViews, uploads, screenings) and optionally set extra fields. */
export function bumpVisitor(visitorId, field, amount = 1, extraSet = {}) {
  if (!visitorId) return;
  const entry = entryFor(visitorId);
  entry.inc[field] = (entry.inc[field] || 0) + amount;
  Object.assign(entry.set, extraSet);
}

export async function flushActivity() {
  if (pending.size === 0 || mongoose.connection.readyState !== 1) return;

  const batch = [...pending.entries()];
  pending.clear();

  const ops = batch.map(([visitorId, entry]) => {
    const update = {
      $setOnInsert: { firstSeen: entry.firstSeen },
      // A returning visitor becomes eligible for retention purging again
      $set: { ...entry.set, dataPurgedAt: null },
    };
    if (Object.keys(entry.inc).length > 0) update.$inc = entry.inc;
    return { updateOne: { filter: { _id: visitorId }, update, upsert: true } };
  });

  try {
    await Visitor.bulkWrite(ops, { ordered: false });
  } catch (err) {
    console.warn('[visitorTracker] flush failed:', err.message);
  }
}

setInterval(flushActivity, FLUSH_INTERVAL_MS).unref();
