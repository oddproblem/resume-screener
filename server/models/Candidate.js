import mongoose from 'mongoose';

const experienceSchema = new mongoose.Schema(
  {
    company: String,
    role: String,
    duration: String,
    description: String,
  },
  { _id: false }
);

const educationSchema = new mongoose.Schema(
  {
    degree: String,
    institution: String,
    year: String,
  },
  { _id: false }
);

const candidateSchema = new mongoose.Schema(
  {
    // Ownership
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

    // File reference (GridFS — only for logged-in users)
    fileId: { type: mongoose.Schema.Types.ObjectId, default: null },
    fileName: { type: String, required: true },

    // Extracted fields
    name: { type: String, default: null },
    email: { type: String, default: null },
    phone: { type: String, default: null },
    skills: { type: [String], default: [] },
    experience: { type: [experienceSchema], default: [] },
    education: { type: [educationSchema], default: [] },
    summary: { type: String, default: null },

    // Processing metadata
    rawText: { type: String, select: false }, // excluded by default in list queries
    ocrUsed: { type: Boolean, default: false },
    extractionFailed: { type: Boolean, default: false },

    // Versioning
    version: { type: Number, default: 1 },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Candidate', default: null },
  },
  { timestamps: true }
);

// Index for quick lookup of a user's versions of a named file
candidateSchema.index({ userId: 1, fileName: 1, version: -1 });
candidateSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model('Candidate', candidateSchema);
