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
