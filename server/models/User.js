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
      enum: ['recruiter'],
      default: 'recruiter',
    },
    company: { type: String, default: 'Enterprise HR' },
    // Browser (visitor session) that created the profile; only it may resume the account
    visitorId: { type: String, default: null },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);

