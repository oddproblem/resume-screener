# Unthinkable Resume Screener

A web app that lets recruiters upload candidate resumes, extract structured data with AI, and compare candidates against a job description. Data is persisted in MongoDB and can be reviewed in the Candidate Repository.

## Demo
- Live demo: https://resume-screener-silk-zeta.vercel.app/
- GitHub: https://github.com/YourUsername/unthinkable-resume-screener
- Demo video: *(add link)*

## Preview
![Dashboard](./screenshots/dashboard.png)

## What It Does
- Upload PDF/TXT resumes (single or batch).
- Extract text, fall back to OCR for scanned files.
- Use OpenRouter (Gemini‑Flash) to parse name, contact, skills, experience, education.
- Save profiles and original files to MongoDB for logged‑in users.
- Create or select a job description and run an AI‑driven fit scoring.
- View stored candidates, jobs, and screening results on the Candidate Repository page.

## Why I Built It
Recruiters waste time manually reading piles of resumes. I wanted a self‑hosted tool that automates extraction and initial ranking while keeping full control of the data.

## How It Works
```
┌─────────────┐   API   ┌───────────────┐   DB   ┌─────────────────────┐
│  Frontend   │──────►│ Express API    │──────►│ MongoDB Atlas (GridFS)│
│ (Vite/React)│       │ (Node.js)      │       │                     │
└─────▲───────┘       └───────▲───────┘       └─────────▲───────────┘
      │                       │                       │
  User actions            Session cookies          AI service
  (upload, login)          (express‑session)       (OpenRouter/Gemini‑Flash)
```
- **Auth** – `express-session` with `connect-mongo` stores the session in MongoDB.
- **File handling** – `multer` streams uploads; PDFs are parsed with `pdf-parse` or OCR via `tesseract.js`.
- **GridFS** – Binary resume files are saved in a dedicated bucket.
- **AI extraction** – `extractResumeData` sends raw text to OpenRouter; the LLM returns a structured JSON profile.
- **Screening** – `scoreCandidate` prompts the LLM with the job description and candidate profile to produce a numeric fit score and justification.

## Tech Stack
| Layer      | Technology |
|------------|------------|
| Frontend   | Vite, React, React Router, Lucide icons |
| Backend    | Node.js, Express, express‑session |
| Database   | MongoDB Atlas (Mongoose, GridFS) |
| AI / APIs  | OpenRouter (Gemini‑Flash) |
| Deployment | Render (backend) & Vercel (frontend) |

## Key Features
- **Resume upload** with OCR fallback.
- **AI‑driven extraction** of name, contact, skills, experience, education.
- **Persistent storage** for logged‑in recruiters; guest mode works without saving.
- **Job description & scoring** with a 1‑10 fit scale and explanatory notes.
- **Candidate repository** with versioning, search, and detail view.
- **Export utilities** (CSV/JSON) for shortlists.
- **Clear database** button with confirmation modal.

## Screenshots

### Dashboard
![Dashboard](./screenshots/dashboard.png)
*Main upload interface with drag-and-drop zone and navigation bar.*

### Resume Ingestion
![Ingestion](./screenshots/ingestion.png)
*Uploading resumes — the app parses text and triggers AI extraction.*

### Scored Output
![Scored Output](./screenshots/scored%20output.png)
*Candidate cards with extracted profile data after processing.*

### Scoring Panel
![Scoring](./screenshots/scoring.png)
*AI fit scoring against a job description — enter a JD and run the screener.*

### Sample Score Card
![Score Card](./screenshots/sample%20score%20card.png)
*Per-candidate score card with numeric fit score and justification notes.*

### AI Comments (Gemini)
![Gemini Comments](./screenshots/gemini%20comment%20.png)
*AI-generated commentary explaining candidate strengths and gaps.*

### Candidate Database
![Candidate DB](./screenshots/candidate%20db.png)
*Candidate Repository page showing stored profiles from previous sessions.*

## Technical Highlights
- **Cross‑origin session cookies** – `trust proxy` and `SameSite=None; Secure` enable session persistence across Render and Vercel.
- **Rate limiting** on API endpoints to protect LLM quota.
- **Dynamic CORS** that trusts localhost and the deployed Vercel URL.
- **GridFS streaming** for efficient storage of large PDFs.
- **Nightly cron job** to remove anonymous candidates older than 7 days.

## Project Structure
```
d:\unthinkable\
├─ client/          # React + Vite frontend
│  ├─ src/
│  │  ├─ api/          # Axios instance
│  │  ├─ components/   # Navbar, UploadZone, CandidateCard, etc.
│  │  ├─ context/      # Auth, Screening, Theme
│  │  └─ pages/       # Screener, HistoryPage, NotFound
├─ server/          # Express backend
│  ├─ config/        # DB & GridFS configuration
│  ├─ middleware/    # Multer upload, auth guard
│  ├─ models/        # Candidate, Job, ScreeningResult, User
│  ├─ routes/        # auth, candidates, jobs, screening, history
│  └─ services/       # extractor, scorer, pdfParser, ocrParser
├─ start.bat        # One‑click Windows launcher
├─ .gitignore
└─ README.md
```

## Getting Started
1. **Clone the repo**
   ```bash
   git clone https://github.com/YourUsername/unthinkable-resume-screener.git
   cd unthinkable-resume-screener
   ```
2. **Create `.env`** in `server/` (copy from `.env.example`)
   ```env
   MONGO_URI=mongodb+srv://<user>:<password>@cluster0.v5f6qv8.mongodb.net/resume-screener?retryWrites=true&w=majority
   OPENROUTER_API_KEY=sk-or-...
   SESSION_SECRET=your_random_secret
   CLIENT_URL=http://localhost:5173
   BACKEND_URL=http://localhost:5000
   NODE_ENV=development
   PORT=5000
   ```
3. **Start services** (Windows shortcut)
   ```bash
   ./start.bat
   ```
   This launches the backend on `http://localhost:5000` and the Vite dev server on `http://localhost:5173`.
4. Open the app in a browser, click **Instant HR Demo** to create a demo recruiter, then upload resumes.

## Challenges & Solutions
- **Cross‑origin session cookies** – required `app.set('trust proxy', 1)` and `SameSite=None; Secure` for sessions to survive between Render and Vercel.
- **Large PDF handling** – streamed uploads directly to GridFS to avoid loading entire files into memory.
- **OCR fallback** – integrated `tesseract.js` when `pdf-parse` returns no text.
- **LLM rate limits** – added per‑endpoint rate limiting middleware and exponential back‑off on extraction failures.

## Future Improvements
- Move screening to a background worker (e.g., BullMQ) for large batches.
- Export screening reports as PDF.
- Add role‑based access for teams.
- Implement dark‑mode toggle persisting in local storage.

## License
*No license file is provided.*

## Author
Argha – Full‑stack developer focused on AI‑augmented productivity tools.
```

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
