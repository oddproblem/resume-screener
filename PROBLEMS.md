# 🛠️ Problems Encountered & Resolutions Log

This document records the major technical challenges, performance bottlenecks, and architectural issues encountered during the development of the Unthinkable HR Resume Screener platform, along with their exact resolutions.

---

### 1. GCP Organization & Verification Delays

* **Problem**:
  Direct Google Cloud Platform (GCP) billing verification and API key provisioning for `@google/genai` was blocked by enterprise verification queues and regional quota approvals, stalling development.
* **Root Cause**:
  GCP API keys require enterprise organization verification and billing links for sustained quota access.
* **Resolution**:
  Migrated the backend LLM architecture from direct `@google/genai` SDK to **OpenRouter API** (`https://openrouter.ai/api/v1`). Created `llmPool.js` using a standard fetch-based OpenAI-compatible client. This provided instant key provisioning with zero GCP bureaucracy.

---

### 2. High Latency & Queuing on OpenRouter Free-Tier Models (`:free`)

* **Problem**:
  Resume extraction and screening requests were taking **15 to 25 seconds per resume**, causing batch uploads of 5+ resumes to take over a minute or fail with 429 rate-limit errors.
* **Root Cause**:
  Free-tier models (`google/gemma-4-31b-it:free`, `openrouter/free`) use OpenRouter's shared public queue. When multiple requests hit the API simultaneously, OpenRouter throttles and queues requests globally.
* **Resolution**:
  Added **$5 credit** to OpenRouter for priority paid tier routing. Updated `MODEL_CHAIN` in `server/services/llmPool.js` to set **`google/gemini-2.5-flash`** as primary. Response times dropped from 20 seconds to **under 1 second** per call at an average cost of $0.0001 per resume.

---

### 3. Inaccurate Candidate Name Extraction via Brittle Regex

* **Problem**:
  The resume parser was misidentifying candidate names (e.g. naming candidates *"Curriculum Vitae"*, *"Page 1"*, or company names).
* **Root Cause**:
  The fallback parser relied on regex pattern matching (`/^[A-Z][a-z]+(\s+[A-Z][a-z]+)+/`) across the top 5 lines of PDF text. Real resumes have diverse layouts, multi-column headers, icons, and styling text that broke simple regex heuristics.
* **Resolution**:
  Shifted candidate name extraction to be **100% AI-driven**. Updated the prompt in `server/services/extractor.js` to instruct Gemini Flash to isolate the candidate's real full name from header text. Added a clean filename fallback parser (`deriveCleanNameFromFileName`) as a safety net if text is un-parseable.

---

### 4. Loss of Bulk Screening State on Route Navigation

* **Problem**:
  When users clicked "Candidate DB" (`/history`) while bulk screening was in progress, all active progress (progress bar, evaluation results, candidate list) was wiped out.
* **Root Cause**:
  Screening state (`isScreening`, `screeningProgress`, `results`, `candidates`) lived locally inside the `Screener.jsx` component. Navigating away unmounted `Screener.jsx`, destroying component state.
* **Resolution**:
  Created a global **`ScreeningContext`** ([client/src/context/ScreeningContext.jsx](file:///d:/unthinkable/client/src/context/ScreeningContext.jsx)) and wrapped the React application in `<ScreeningProvider>`. Lifted all screening execution and state into the context. Added a live Navbar progress pill (`Screening (65%)...`) so users can navigate freely between pages while screening runs continuously in the background.

---

### 5. Server Port `EADDRINUSE: address already in use :::5000`

* **Problem**:
  Running `npm start` in the terminal resulted in `Error: listen EADDRINUSE :::5000`.
* **Root Cause**:
  A background daemon task launched in an earlier step was already running `index.js` on port 5000, preventing a second server instance from binding to the same port.
* **Resolution**:
  Terminated duplicate background tasks using `manage_task` and ran process cleanup scripts (`Get-NetTCPConnection` / `Stop-Process`). Built `start.bat` to manage clean single-instance startups for both frontend and backend.

---

### 6. API Key Security & Environment Isolation

* **Problem**:
  Ensuring API keys (such as `OPENROUTER_API_KEY`) and MongoDB credentials are never exposed in public Git repositories.
* **Root Cause**:
  Accidental commits of `.env` files or hardcoded key strings.
* **Resolution**:
  Enforced `.env` and `**/.env` rules in `.gitignore`. Verified all backend services load keys strictly via `process.env.OPENROUTER_API_KEY`. Created `server/.env.example` with safe placeholder strings for public repository documentation.

---

### 7. Cross-Origin Session Cookies Not Persisting (Render + Vercel)

* **Problem**:
  After deploying the backend to Render and the frontend to Vercel, user sessions were not persisting. Every request was treated as unauthenticated even after a successful login. Data was not being saved to MongoDB despite no errors on the backend.
* **Root Cause**:
  Two separate issues:
  1. The Express server was behind Render's reverse proxy, so `req.secure` returned `false`, causing `express-session` to not set the `Secure` flag on cookies.
  2. Cross-origin cookies between `*.vercel.app` and `*.onrender.com` require `SameSite=None; Secure` — which only works if Express trusts the proxy.
* **Resolution**:
  Added `app.set('trust proxy', 1)` to `server/index.js`. Updated the session cookie config to `sameSite: 'none'` and `secure: true` in production. This allowed the browser to send cookies cross-origin and sessions to persist correctly on Atlas.

---

### 8. `/history` Route Returning 404 on Vercel

* **Problem**:
  Navigating directly to `https://resume-screener-silk-zeta.vercel.app/history` returned a 404 error instead of loading the Candidate Repository page.
* **Root Cause**:
  Vite builds a single-page application (SPA). Vercel serves static files directly; a request to `/history` looks for a physical `history/index.html` file, which doesn't exist. The React Router client-side routing only works when the entry `index.html` is served for all paths.
* **Resolution**:
  Created `client/vercel.json` with a catch-all rewrite rule:
  ```json
  { "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
  ```
  Also added `client/public/_redirects` (`/* /index.html 200`) as a Netlify fallback. After redeployment, all routes resolved correctly.

---

### 9. MongoDB Atlas Not Receiving Any Data

* **Problem**:
  After switching from a local MongoDB instance to MongoDB Atlas, no documents were being written. The app appeared to work but the Atlas dashboard showed empty collections.
* **Root Cause**:
  The `MONGO_URI` in the Render environment variable was missing the database name in the connection string. Mongoose connected successfully to the cluster but defaulted to the `test` database instead of `resume-screener`, so all queries went to a different database than what the Atlas dashboard was showing.
* **Resolution**:
  Updated the Atlas URI to explicitly include the database name:
  `mongodb+srv://user:pass@cluster0.v5f6qv8.mongodb.net/resume-screener?retryWrites=true&w=majority`
  Also confirmed the Atlas IP Access List allowed `0.0.0.0/0` for Render's dynamic IP egress.

---

### 10. Accidental Commit of Test Files and PDF to Repository

* **Problem**:
  Files including `cookies.txt`, `cookies_clear.txt`, `design.txt`, and `smart resume screener (1).pdf` were unintentionally committed and pushed to the public GitHub repository.
* **Root Cause**:
  These files were created in the project root during local testing and debugging and were not added to `.gitignore` before the initial `git add .` was run.
* **Resolution**:
  Removed all four files from git tracking using `git rm --cached` and committed the removal. Updated `.gitignore` to exclude `*.txt`, `*.pdf`, and other test artifacts from future commits.
