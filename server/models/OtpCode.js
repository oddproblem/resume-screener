import mongoose from 'mongoose';

/**
 * Pending email login code. One document per email; requesting a new code replaces the old one.
 * Only an HMAC of the code is stored. Mongo's TTL monitor deletes expired documents.
 */
const otpCodeSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true },
    codeHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    // Send throttling: sends counted per rolling hour window
    lastSentAt: { type: Date, required: true },
    windowStart: { type: Date, required: true },
    sendsInWindow: { type: Number, default: 1 },
    // Profile details typed with the request, applied when an account is created
    name: { type: String, default: null },
    company: { type: String, default: null },
  },
  { timestamps: true }
);

// Keep the document an hour past expiry so the hourly send cap still applies, then let Mongo drop it
otpCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 60 });

export default mongoose.model('OtpCode', otpCodeSchema);
