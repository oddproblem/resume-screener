import mongoose from 'mongoose';

/** One row per candidate email HRez attempted to send. Used for the per-visitor daily cap and "already mailed" badges. */
const mailLogSchema = new mongoose.Schema(
  {
    ownerId: { type: String, required: true },
    candidateId: { type: mongoose.Schema.Types.ObjectId, ref: 'Candidate', required: true },
    email: { type: String, required: true },
    kind: { type: String, enum: ['selected', 'rejected'], required: true },
    jobTitle: { type: String, default: '' },
    status: { type: String, enum: ['sent', 'failed'], required: true },
    error: { type: String, default: null },
  },
  { timestamps: true }
);

mailLogSchema.index({ ownerId: 1, createdAt: -1 });
mailLogSchema.index({ candidateId: 1, createdAt: -1 });

export default mongoose.model('MailLog', mailLogSchema);
