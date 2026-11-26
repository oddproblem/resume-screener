import mongoose from 'mongoose';

const jobSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
  },
  { timestamps: true }
);

jobSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model('Job', jobSchema);
