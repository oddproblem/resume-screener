import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    googleId: { type: String, sparse: true },
    isTest: { type: Boolean, default: false },
    email: { type: String, required: true },
    name: { type: String, required: true },
    avatar: { type: String, default: null },
    role: {
      type: String,
      enum: ['job_seeker', 'recruiter'],
      default: 'job_seeker',
    },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
