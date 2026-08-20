import mongoose from 'mongoose';

const screeningResultSchema = new mongoose.Schema(
  {
    candidateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Candidate',
      required: true,
    },
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
    },
    score: { type: Number, min: 1, max: 10, required: true },
    verdict: {
      type: String,
      enum: ['Strongly Recommended', 'Recommended', 'Maybe', 'Not Recommended'],
      required: true,
    },
    strengths: { type: [String], default: [] },
    gaps: { type: [String], default: [] },
    justification: { type: String, required: true },
  },
  { timestamps: true }
);

// Unique per candidate+job pair — re-running replaces the old result
screeningResultSchema.index({ candidateId: 1, jobId: 1 }, { unique: true });

export default mongoose.model('ScreeningResult', screeningResultSchema);
