import mongoose from 'mongoose';

/**
 * One document per browser session cookie. `_id` is the visitor ID stored in the session
 * and used as the owner (`userId`) of every Candidate / Job the visitor creates.
 * Kept indefinitely so the admin panel can show everyone who ever opened the site.
 */
const visitorSchema = new mongoose.Schema(
  {
    ip: { type: String, default: null },
    userAgent: { type: String, default: null },
    firstSeen: { type: Date, default: Date.now },
    lastSeen: { type: Date, default: Date.now },
    lastPath: { type: String, default: null },
    requestCount: { type: Number, default: 0 },
    pageViews: { type: Number, default: 0 },
    uploads: { type: Number, default: 0 },
    screenings: { type: Number, default: 0 },
    // Set when the nightly retention job (or the admin) deletes this visitor's stored data
    dataPurgedAt: { type: Date, default: null },
  },
  { versionKey: false }
);

visitorSchema.index({ lastSeen: -1 });

export default mongoose.model('Visitor', visitorSchema);
