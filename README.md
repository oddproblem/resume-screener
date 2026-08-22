# 🚀 Unthinkable HR Resume Screener & Candidate Fit Platform

An enterprise-grade, AI-powered resume screening, structured parsing, and candidate fit evaluation platform. Built to ingest batch candidate resumes (PDF / TXT), extract technical competencies using Google Gemini 2.5 Flash via OpenRouter Paid API, evaluate fit against Job Descriptions with strict recruiter rubrics, and maintain persistent candidate repository history.

---

## 🌟 Key Features

* **⚡ Batch Resume Ingestion & OCR Support**:
  * Upload up to 10 PDF or TXT resumes simultaneously.
  * Automated `pdf-parse` text extraction with fallback `tesseract.js` OCR for scanned or image-based PDFs.

* **🤖 AI-Driven Candidate Structured Extraction**:
  * Powered by **OpenRouter Paid API (`google/gemini-2.5-flash`)** for priority routing and sub-second structured JSON parsing.
  * Accurately extracts Full Candidate Name, Email, Phone, Verified Technical Skills, Work History, Education, and 2-sentence Executive Summaries.
  * Clean filename fallback parsing (`Jane_Doe_Resume.pdf` → `Jane Doe`) if AI is unreachable.

* **🎯 Calibrated Candidate Fit Scoring**:
  * Evaluates candidates against custom or preset Job Descriptions on a strict **1–10 Fit Scale**:
    * **9–10**: Strongly Recommended (Meets/exceeds core stack & experience)
    * **7–8**: Recommended (Solid match with minor secondary gaps)
    * **5–6**: Maybe (Partial fit / technology shortfall)
    * **1–4**: Not Recommended (Domain mismatch or experience gap)
  * Generates concrete resume evidence strengths, identified shortfalls, and transparent recruiter justifications.

* **🔄 Global Screening State & Navigation Persistence**:
  * Built with React `ScreeningContext` — switching between **Bulk Screener** (`/`) and **Candidate DB** (`/history`) **does not reset or interrupt active screening**.
  * Includes a live Navbar progress pill (`Screening (65%)...`) allowing one-click navigation back to active screening sessions.

* **🗄️ Candidate & Job Repository**:
  * MongoDB persistence for candidates, job criteria, versioning, and screening results.
  * Integrated **Clear Database** button with safety confirmation modal to wipe test records directly from the UI.

* **📊 Export & Utilities**:
  * One-click export of shortlists to **CSV** and **JSON** with UTF-8 encoding.
  * Executive summary clipboard copy for quick sharing.
  * Dark & Light theme mode with glassmorphism UI.

---

## 🏗️ Technology Stack

### Frontend:
* **Framework**: React 19 + Vite 8
* **Routing**: React Router 7
* **Styling**: Vanilla CSS with Design System Tokens & Dark/Light mode theme engine
* **Icons**: Lucide React

### Backend:
* **Runtime**: Node.js (ES Modules)
* **Framework**: Express.js
* **Database**: MongoDB with Mongoose ODM
* **AI Provider**: OpenRouter API (`https://openrouter.ai/api/v1`)
  * **Primary Model**: `google/gemini-2.5-flash` (Priority Paid Tier)
  * **Fallback Chain**: `google/gemini-2.5-flash-lite`, `openai/gpt-4o-mini`, `openrouter/free`
* **File Handling**: Multer, GridFS, `pdf-parse`, `tesseract.js`

---

## ⚙️ Environment Configuration

Create a `.env` file in the `server/` directory (refer to `server/.env.example`):

```env
MONGO_URI=mongodb://127.0.0.1:27017/resume-screener
OPENROUTER_API_KEY=sk-or-v1-your-openrouter-key-here
SESSION_SECRET=your_random_session_secret
BACKEND_URL=http://localhost:5000
CLIENT_URL=http://localhost:5173
NODE_ENV=development
PORT=5000
```

> ⚠️ **Security Note**: Never commit your `OPENROUTER_API_KEY` to source control. Ensure `server/.env` remains listed in `.gitignore`.

---

## 🚀 Getting Started

### Quick Start (Windows One-Click Launcher)
Double-click `start.bat` in the project root folder. It will:
1. Start the Node.js backend server on `http://localhost:5000`.
2. Start the Vite React client on `http://localhost:5173`.
3. Open `http://localhost:5173` automatically in your web browser.

### Manual Setup

#### 1. Backend Setup:
```bash
cd server
npm install
node --env-file=.env index.js
```

#### 2. Frontend Setup:
```bash
cd client
npm install
npm run dev
```

---

## 📁 Directory Structure

```
d:\unthinkable\
├── client/                      # React 19 + Vite Frontend
│   ├── src/
│   │   ├── api/                 # Axios client configuration
│   │   ├── components/          # CandidateCard, Navbar, UploadZone, RoleModal
│   │   ├── context/             # ScreeningContext, AuthContext, ThemeContext
│   │   ├── pages/               # Screener, HistoryPage, NotFound
│   │   └── data/                # Job presets and sample candidates
├── server/                      # Express + MongoDB Backend
│   ├── config/                  # Database & GridFS configuration
│   ├── middleware/              # Upload middleware
│   ├── models/                  # Candidate, Job, ScreeningResult, User schemas
│   ├── routes/                  # Screening, Candidates, Jobs, History, Auth routes
│   └── services/                # llmPool, extractor, scorer, ocrParser, pdfParser
├── start.bat                    # One-click Windows startup script
├── PROBLEMS.md                  # Comprehensive troubleshooting and resolution log
└── README.md                    # Project documentation
```
