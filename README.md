# 🚀 Smart Resume Screener & Semantic Candidate Matching Platform

An AI-native technical recruitment and resume fit analysis platform designed with the **Unthinkable Solutions** visual design aesthetic. The platform features two dedicated workflows:
1. **👤 Job Seeker Mode**: Check your resume fit against any target Job Description (1–10 match score, key strengths, skill/experience gaps, and ATS guidance) + **Resume Version Diff (V1 vs V2)** to track resume improvements across iterations.
2. **🏢 HR / Recruiter Mode**: Ingest multiple candidate PDFs/TXT files in bulk, parse structured data with OCR fallback, execute multi-candidate semantic screening with Gemini 3.6 Flash, filter ranked shortlists, and export results (JSON/CSV).

---

## 🏛 Architecture Overview

```
                          ┌───────────────────────────┐
                          │   Frontend Application    │
                          │   (React 19 + Vite + CSS) │
                          └─────────────┬─────────────┘
                                        │ REST APIs
                                        ▼
                          ┌───────────────────────────┐
                          │   Node.js / Express API   │
                          │      (Port: 5000)         │
                          └─────────────┬─────────────┘
                                        │
             ┌──────────────────────────┼──────────────────────────┐
             ▼                          ▼                          ▼
┌─────────────────────────┐ ┌───────────────────────┐ ┌─────────────────────────┐
│     Document Ingestion  │ │    Semantic Reasoning │ │   Database & Storage    │
│  • pdf-parse (Text)     │ │  • Gemini 3.6 Flash   │ │  • MongoDB (Candidates) │
│  • Tesseract.js (OCR)   │ │  • Structured JSON    │ │  • MongoDB (Jobs/Scores)│
│  • @napi-rs/canvas      │ │  • Version Diffing    │ │  • GridFS (Resume PDFs) │
└─────────────────────────┘ └───────────────────────┘ └─────────────────────────┘
```

### End-to-End Pipeline
1. **Document Ingestion**: Uploaded resumes (`.pdf`, `.txt`) are read via `pdf-parse`. If text layer is missing or corrupted (scanned/image PDF), it automatically triggers OCR fallback rendering pages through `@napi-rs/canvas` and `Tesseract.js`.
2. **Structured Extraction**: Raw text is converted into structured JSON (Candidate Name, Email, Phone, Skills array, Experience array, Education array, and Professional Summary) using **Google Gemini 3.6 Flash**.
3. **Semantic Fit Analysis**: The candidate profile is evaluated against the target Job Description to generate:
   - **Score**: Integer (1–10)
   - **Verdict**: `Strongly Recommended` | `Recommended` | `Maybe` | `Not Recommended`
   - **Key Strengths**: Evidence-backed positive alignment points
   - **Critical Gaps**: Missing requirements or domain deficits
   - **Justification**: 2–3 sentence recruiter rationale with direct evidence
4. **Resume Version Comparison**: Compares two iterations of a candidate's resume and classifies every change into `improvements`, `regressions`, `neutral`, and overall `verdict` (`Significantly Better`, `Slightly Better`, `No Change`, etc.).
5. **Persistence**: Candidates, Jobs, and Screening Results are persisted in MongoDB with user-session isolation.

---

## 🤖 LLM Prompts

### 1. Structured Resume Data Extraction Prompt
```text
You are a precise resume parser. Extract structured information from the resume text below.
Return ONLY valid JSON — no markdown code blocks, no explanation, no extra text.
If a field cannot be determined, use null or an empty array.

Required output structure:
{
  "name": "Full Name or null",
  "email": "email@example.com or null",
  "phone": "phone number or null",
  "skills": ["skill1", "skill2"],
  "experience": [
    {
      "company": "Company Name",
      "role": "Job Title",
      "duration": "Jan 2022 – Mar 2024",
      "description": "What they did in 1–2 sentences"
    }
  ],
  "education": [
    {
      "degree": "B.Tech Computer Science",
      "institution": "University Name",
      "year": "2021 or null"
    }
  ],
  "summary": "A concise 2-sentence professional summary in third person."
}

Resume text:
---
${resumeText}
---
```

### 2. Semantic Fit & Scoring Prompt
```text
You are a senior technical recruiter with 15 years of experience evaluating engineering candidates.
Compare the candidate profile against the job description and produce a structured evaluation.

Scoring guide:
  9–10 → Exceptional fit. Strong hire.
  7–8  → Good fit. Recommend for interview.
  5–6  → Partial fit. Worth a conversation.
  3–4  → Weak fit. Significant gaps.
  1–2  → Poor fit. Does not meet requirements.

Job Description:
---
${jobDescription}
---

Candidate Profile:
---
${JSON.stringify(candidateProfile, null, 2)}
---

Return ONLY valid JSON — no markdown, no explanation outside the JSON.

{
  "score": <integer 1–10>,
  "verdict": "<one of: Strongly Recommended | Recommended | Maybe | Not Recommended>",
  "strengths": ["concrete strength citing specific resume evidence", "..."],
  "gaps": ["specific missing requirement", "..."],
  "justification": "2–3 sentences explaining the score with direct evidence from the resume."
}
```

### 3. Resume Version Evolution & Comparison Prompt
```text
You are a professional career coach and resume strategist.
Compare two versions of a person's resume and classify each change.

Resume Version A (older):
---
${JSON.stringify(versionA, null, 2)}
---

Resume Version B (newer):
---
${JSON.stringify(versionB, null, 2)}
---

Return ONLY valid JSON — no markdown, no explanation outside the JSON.

{
  "improvements": ["change that clearly makes the resume stronger and why"],
  "regressions": ["change that weakens the resume and why"],
  "neutral": ["change that is neither better nor worse"],
  "verdict": "<one of: Significantly Better | Slightly Better | No Change | Slightly Worse | Significantly Worse>",
  "summary": "2–3 sentences summarising the overall evolution between the two versions."
}
```

---

## 🛠 Features & Capabilities

| Feature | Job Seeker Mode | HR / Recruiter Mode |
| :--- | :---: | :---: |
| **Single Resume Upload** | ✅ | ✅ |
| **Bulk / Batch Multi-Resume Ingestion** | — | ✅ |
| **Preset Technical Roles (Full-Stack, AI, DevOps, Design)** | ✅ | ✅ |
| **Custom Job Description Editor** | ✅ | ✅ |
| **OCR Fallback for Scanned Resumes** | ✅ | ✅ |
| **Score Ring Gauge (1–10) & Verdict Badges** | ✅ | ✅ |
| **Evidence-Backed Strengths & Missing Gaps** | ✅ | ✅ |
| **Recruiter Justification Quotation** | ✅ | ✅ |
| **Resume Version Diff (V1 vs V2)** | ✅ | ✅ |
| **Candidate Shortlist & Ranking KPIs** | — | ✅ |
| **Verdict Filtering, Min-Score Slider & Search** | — | ✅ |
| **Export Shortlist to CSV / JSON / Clipboard Summary** | ✅ | ✅ |
| **MongoDB Persistence & Candidate Document Inspector** | — | ✅ |
| **Instant Role Switcher in Navigation** | ✅ | ✅ |

---

## 💻 Tech Stack

- **Frontend**: React 19, React Router v7, Lucide Icons, Vanilla CSS Design System (Unthinkable aesthetic).
- **Backend API**: Node.js, Express, Multer, Express-Session, Connect-Mongo.
- **AI & LLM Engine**: `@google/genai` (Google Gemini 3.6 Flash).
- **Document Parsing**: `pdf-parse`, `pdfjs-dist`, `@napi-rs/canvas`, `tesseract.js`.
- **Database**: MongoDB & GridFS (via Mongoose).

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- Node.js (v18+)
- MongoDB (local or Atlas connection string)
- Gemini API Key

### 2. Backend Setup
```bash
cd server
npm install
# Ensure server/.env has:
# MONGO_URI=mongodb://127.0.0.1:27017/resume-screener
# GEMINI_API_KEY=your_gemini_api_key
# PORT=5000
npm start
```

### 3. Frontend Setup
```bash
cd client
npm install
npm run dev
```

Visit `http://localhost:5173` to explore the application!
