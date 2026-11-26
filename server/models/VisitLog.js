import mongoose from 'mongoose';

const VISIT_LOG_TTL_DAYS = 90;

/** One document per client-side page view. Expires automatically after 90 days. */
const visitLogSchema = new mongoose.Schema(
  {
    visitorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Visitor', required: true },
    path: { type: String, required: true },
    referrer: { type: String, default: null },
    ip: { type: String, default: null },
    userAgent: { type: String, default: null },
    at: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

visitLogSchema.index({ at: 1 }, { expireAfterSeconds: VISIT_LOG_TTL_DAYS * 24 * 60 * 60 });
visitLogSchema.index({ visitorId: 1, at: -1 });

export default mongoose.model('VisitLog', visitLogSchema);
