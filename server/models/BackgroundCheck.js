import mongoose from 'mongoose';

/**
 * Latest OSINT background check per candidate (re-running replaces it).
 * Reports expire automatically OSINT_RETENTION_DAYS (default 30) after the last run.
 */
const RETENTION_DAYS = Math.max(1, parseInt(process.env.OSINT_RETENTION_DAYS, 10) || 30);

const backgroundCheckSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true },
    candidateId: { type: mongoose.Schema.Types.ObjectId, ref: 'Candidate', required: true },
    report: { type: mongoose.Schema.Types.Mixed, required: true },
    // When the recruiter confirmed candidate consent for the run that produced this report
    consentConfirmedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

backgroundCheckSchema.index({ candidateId: 1 }, { unique: true });
backgroundCheckSchema.index({ ownerId: 1 });
// Data retention: MongoDB deletes the report RETENTION_DAYS after it was last updated
backgroundCheckSchema.index({ updatedAt: 1 }, { expireAfterSeconds: RETENTION_DAYS * 24 * 60 * 60 });

export default mongoose.model('BackgroundCheck', backgroundCheckSchema);
