import mongoose from 'mongoose';

/** Latest OSINT background check per candidate (re-running replaces it). */
const backgroundCheckSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true },
    candidateId: { type: mongoose.Schema.Types.ObjectId, ref: 'Candidate', required: true },
    report: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

backgroundCheckSchema.index({ candidateId: 1 }, { unique: true });
backgroundCheckSchema.index({ ownerId: 1 });

export default mongoose.model('BackgroundCheck', backgroundCheckSchema);
