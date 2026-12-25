# Froggie Backend Architecture & Integration Blueprint

> Complete roadmap aligning your future **Supabase + Node/Edge Backend + Groq AI Proxy** with the existing React + TypeScript + Redux Toolkit frontend in `d:\myProjects\froggie-site`.

---

## 1. Frontend vs Backend Responsibility Split

Right now, because there is no backend server running yet, the frontend includes lightweight **Preview Mode Simulators** so every page, workflow, cache, and error state works smoothly during development. Below is what stays strictly on the frontend vs what moves to the backend when you build it.

### Stays Permanently on Frontend (`src/`)
- **Routing & Code Splitting**: `src/router/AppRouter.tsx` (`/login`, `/signup`, `/forgot-password`, `/dashboard`, `/templates`, `/resume`, `/ats`, `/interviewer`, `/settings`).
- **UI State & Caching**: Redux Toolkit + RTK Query caches (`src/store/api/*`, `src/utils/cacheManager.ts` TTL `PersistentCacheStore` & `dedupeRequest`).
- **Client Form Validation**: `react-hook-form` in ATS Inputs, AI Interviewer Setup, Auth forms, and Settings.
- **Instant Client LaTeX Rendering & Editor UX**: Multi-file tree, inline create/rename, split panes, live A4 preview pagination (`src/utils/latexStructure.ts`, `src/components/resume/LatexFaithfulSheet.tsx`), cover letter classification (`isLikelyCoverLetterLatex` in `src/utils/latexProject.ts`), real-time client syntax highlighting (`src/utils/latexDiagnostics.ts`), and print/export fallbacks.
- **Error Boundaries & Graceful UI Notices**: `ErrorBoundary`, `AlertBanner`, `EmptyState`, `Toast`.

### Temporary Frontend Preview Simulators (Move to Backend)
| Current Frontend Module | Current Temporary Behavior | Target Backend Replacement |
| :--- | :--- | :--- |
| `src/store/api/authApi.ts` | `localStorage` user table + hardcoded demo code `482910` | **Supabase Auth** (Email/Password, Google Gmail OAuth, real Email OTP/reset links) |
| `src/services/resumeStorageService.ts` | `localStorage` (`froggie_resume_doc_v1_*`) CRUD & `runLatexCompilation` | **Supabase PostgreSQL + RLS** CRUD endpoints + optional server `pdflatex` compile |
| `src/services/templateService.ts` | Returns `[]` until `VITE_TEMPLATES_API_URL` is set | **REST API + Supabase Storage / Cloudflare R2** `.tex` bundles & CDN thumbnails |
| `src/utils/atsMatcher.ts` & `src/store/api/atsApi.ts` | Keyword matching, priority weights, skill-gap summary, `.tex`/`.txt` reading | **PDF/DOCX Text & Layout Extractor** + **Semantic Embeddings (`pgvector`)** + **Groq Critique** |
| `src/services/aiService.ts` | Deterministic LaTeX/ATS/Role-Tailor fallbacks when `VITE_AI_API_BASE_URL` is unset | **Groq LPU Backend Proxy** (`POST /ai/fix-latex`, `/ai/optimize-ats`, `/ai/tailor-resume`) |
| `src/services/interviewerService.ts` | Resume-grounded question synthesis & answer/coach evaluator | **Groq AI Interviewer Proxy** (`POST /ai/interviewer/questions`, `POST /ai/interviewer/evaluate`) |
| `src/services/progressAnalyticsService.ts` | `localStorage` + cached growth metrics & 7-day daily habit streak | **Supabase Analytics API** (`GET /api/analytics/growth`, `POST /api/analytics/sessions`) |

---

## 2. Environment Variables (`VITE_*`)

Create a `.env` file on the frontend once backend endpoints are live (never expose `GROQ_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` variables):

```env
# Already read by src/services/aiService.ts
VITE_AI_API_BASE_URL=https://api.froggie.site
# Optional per-route overrides:
# VITE_AI_FIX_LATEX_URL=https://api.froggie.site/ai/fix-latex
# VITE_AI_ATS_FIX_URL=https://api.froggie.site/ai/optimize-ats
# VITE_AI_TAILOR_URL=https://api.froggie.site/ai/tailor-resume

# Already read by src/services/templateService.ts
VITE_TEMPLATES_API_URL=https://api.froggie.site/templates

# Already read by src/services/progressAnalyticsService.ts
VITE_GROWTH_ANALYTICS_API_URL=https://api.froggie.site/api/analytics

# Recommended for Supabase Auth + Resume/ATS API integration
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_public_anon_key
VITE_API_BASE_URL=https://api.froggie.site
```

Backend `.env` (server-only, never sent to browser):
```env
GROQ_API_KEY=gsk_...
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...
ADMIN_ALLOWED_ORIGINS=https://admin.froggie.site
APP_ALLOWED_ORIGINS=https://froggie.site
```

---

## 3. Supabase PostgreSQL Database Schema

Recommended stack: **Supabase (PostgreSQL + `JSONB` + `pgvector` + Supabase Auth)** + **Supabase Storage (or Cloudflare R2)** for `.tex` bundles, thumbnails, uploaded PDFs, and compiled PDFs.

### Table 1: `profiles`
Links `1:1` with `auth.users` via trigger on signup.
- `id` (`uuid`, PK, references `auth.users(id) on delete cascade`)
- `full_name` (`text`)
- `email` (`text`, unique)
- `auth_provider` (`text`: `'email' | 'google'`)
- `role` (`text`, default `'user'`: `'user' | 'admin'` — checked by `admin.froggie.site` middleware)
- `preferences` (`jsonb` — theme, notification toggles from `SettingsPage`)
- `created_at` (`timestamptz`)

### Table 2: `resume_projects`
Matches `ResumeDocument` in `src/types/resume.ts` 1:1.
- `id` (`uuid` / `text`, PK)
- `user_id` (`uuid`, FK -> `profiles(id) on delete cascade`, indexed)
- `title` (`text`, not null)
- `document_kind` (`text`, default `'resume'`: `'resume' | 'cover-letter'`)
- `linked_resume_id` (`text`, nullable — connects a generated Cover Letter back to its parent Resume)
- `template` (`text`, default `'classic'`)
- `entry_file` (`text`, default `'main.tex'`)
- `folders` (`jsonb`, default `'[]'`)
- `files` (`jsonb` — array of `{ "path": "main.tex", "content": "..." }`)
- `section_order` (`jsonb`)
- `section_labels` (`jsonb`)
- `data` (`jsonb` — fallback structured profile fields)
- `updated_at` (`timestamptz`, indexed for horizontal Dashboard sorting)

### Table 3: `templates`
Matches `ServerTemplateItem` in `src/types/resume.ts` 1:1 (managed on `admin.froggie.site`).
- `id` (`text`, PK)
- `name` (`text`, not null)
- `description` (`text`)
- `category` (`text` — e.g., `Engineering`, `Academic`, `Minimal`, `Creative`)
- `thumbnail_url` (`text` — public CDN URL to uploaded PNG/WebP A4 preview)
- `tex_source` (`text`, nullable — single-file templates)
- `files` (`jsonb`, nullable — multi-file template bundles `{path, content}[]`)
- `entry_file` (`text`, default `'main.tex'`)
- `folders` (`jsonb`, default `'[]'`)
- `accent_hex` (`text`, default `'#059669'`)
- `supports_photo` (`boolean`, default `false`)
- `is_published` (`boolean`, default `false`)
- `updated_at` (`timestamptz`)

### Table 4: `ats_reports` (Server-Side Result Caching)
Stores verified ATS analysis keyed by content hash so repeated checks never waste Groq tokens.
- `id` (`uuid`, PK)
- `user_id` (`uuid`, FK -> `profiles(id) on delete cascade`)
- `resume_id` (`text`, nullable)
- `resume_hash` (`text`, indexed)
- `jd_hash` (`text`, indexed)
- `overall_score` (`smallint`)
- `target_role` (`text`)
- `report_payload` (`jsonb` — full `AtsComparisonResult` including `skillGapSummary`, `mistakes`, `suggestions`, `parseWarnings`)
- `created_at` (`timestamptz`)
- Unique composite index on `(user_id, resume_hash, jd_hash)` for fast cache hits!

### Table 5: `ai_usage_logs` (Quota & Cost Protection)
- `id` (`uuid`, PK), `user_id` (`uuid`), `endpoint` (`'fix-latex' | 'optimize-ats' | 'tailor-resume' | 'interviewer-questions' | 'interviewer-evaluate'`), `model` (`text`), `prompt_hash` (`text`), `tokens_used` (`integer`), `created_at` (`timestamptz`).

### Table 6: `interview_sessions` (AI Interviewer Reports & Proctoring Audit)
Matches `InterviewSessionSummary` in `src/types/interviewer.ts`:
- `id` (`uuid`, PK), `user_id` (`uuid`, FK -> `profiles(id) on delete cascade`, indexed)
- `resume_title` (`text`), `target_role` (`text`), `difficulty` (`'junior' | 'mid' | 'senior'`)
- `overall_score_pct` (`smallint`), `integrity_score_pct` (`smallint`)
- `answered_count` (`smallint`), `coached_count` (`smallint`), `weak_topics` (`jsonb`)
- `transcript` (`jsonb` — full Voice + Text turn array with timestamps, speaker roles, and score notes)
- `proctor_events` (`jsonb` — timestamped camera obstruction, tab-switch, focus-loss, and clipboard paste telemetry)
- `completed_at` (`timestamptz`, indexed)

### Table 7: `daily_practice_logs` (Habit & Streak Aggregation)
- `id` (`uuid`, PK), `user_id` (`uuid`, FK -> `profiles(id) on delete cascade`)
- `practice_date` (`date`), `actions_count` (`smallint`), `interviews_count` (`smallint`), `resume_updates_count` (`smallint`)
- Unique index on `(user_id, practice_date)` for instant streak computation.

### Row-Level Security (RLS) Rules
- Enable RLS on all tables.
- `resume_projects`, `ats_reports`, `interview_sessions`, `daily_practice_logs`, `profiles`: user can `SELECT / INSERT / UPDATE / DELETE` only where `auth.uid() = user_id`.
- `templates`: any signed-in/public user can `SELECT` where `is_published = true`; only `role = 'admin'` (via service role or admin JWT on `admin.froggie.site`) can write.

---

## 4. Object Storage Buckets

| Bucket Name | Access Level | Stored Assets |
| :--- | :--- | :--- |
| `template-thumbnails` | Public (CDN cached) | High-res A4 preview PNG/WebP images referenced by `thumbnailUrl` |
| `user-uploads` | Private (Signed URLs only) | User-uploaded `.pdf`, `.docx`, `.tex` files sent to ATS Checker or AI Interviewer Studio |
| `compiled-pdfs` | Private (Signed URLs, 7d TTL) | Compiled `.pdf` artifacts from server LaTeX engine for reliable cross-browser download |

---

## 5. Required Backend API Endpoints & Contracts

### A. Authentication (`/api/auth` or Direct Supabase Client SDK)
Replaces `src/store/api/authApi.ts`:
1. **Email Signup & Login**: Supabase `signUp` / `signInWithPassword` returning `{ id, name, email, provider: 'email' }` (`AuthUser`).
2. **Gmail OAuth**: Supabase `signInWithOAuth({ provider: 'google' })` mapped to `{ id, name, email, provider: 'google' }`.
3. **Forgot Password**: Real `resetPasswordForEmail` + `updateUser({ password })` verification instead of demo code `482910`.

### B. Resumes, Cover Letters & LaTeX Compilation
Replaces `src/services/resumeStorageService.ts` & `src/store/api/resumeApi.ts`:
- `GET /api/resumes` -> returns user's `ResumeDocument[]` ordered by `updated_at DESC`.
- `GET /api/resumes/:id` -> returns single `ResumeDocument`.
- `POST /api/resumes` -> creates resume or linked cover letter (`documentKind`, `linkedResumeId`).
- `PATCH /api/resumes/:id` -> autosave updates (`files`, `folders`, `entryFile`, `title`, `sectionOrder`, `updatedAt`).
- `DELETE /api/resumes/:id` -> deletes project + associated ATS cache rows.
- `POST /api/latex/compile` -> *(Recommended Upgrade)* runs sandboxed `pdflatex` / `tectonic` worker on backend to return true compiled PDF bytes + compiler log diagnostics cleanly.

### C. Templates Catalog (`GET /templates`) + Admin (`admin.froggie.site`)
Wired automatically via `VITE_TEMPLATES_API_URL` (`src/services/templateService.ts`):
- `GET /templates` -> returns `ServerTemplateItem[]` of published templates (`is_published = true`).
- **Admin Subdomain Routes (`admin.froggie.site`)**:
  - `POST /admin/templates` -> upload `.tex` project bundle + thumbnail to Storage -> insert into `templates`.
  - `PATCH /admin/templates/:id` -> toggle `is_published`, update preview image or `.tex` files, trigger cache invalidation.
  - `DELETE /admin/templates/:id` -> remove template.

### D. ATS File Parsing, Scoring & Automated Skill-Gap API (`src/store/api/atsApi.ts`)
1. `POST /api/ats/parse-upload` (`multipart/form-data`, max `5 MB`, formats `.pdf`, `.docx`, `.tex`, `.txt`):
   - Extracts clean selectable text from binary PDF (`pdf-parse` / `PyMuPDF`) & DOCX (`mammoth`).
   - Detects layout risks (multi-column reading order distortion, image-only scanned PDF requiring OCR, tables inside headers) and returns:
     ```json
     {
       "fileName": "Aarav_Resume.pdf",
       "fileSizeBytes": 148200,
       "extractedText": "...",
       "parseWarnings": ["Two-column block detected on Page 1; verify reading order."]
     }
     ```
2. `POST /api/ats/analyze`:
   - **Step 1 (Cache Check)**: Hash `resumeText + jdText`; return cached `ats_reports.report_payload` immediately if already computed.
   - **Step 2 (Deterministic + Weighted NLP Extraction)**: Compute `must-have` (2x weight) vs `nice-to-have` (1x weight) overlaps, semantic synonyms (`REST API` <-> `HTTP microservices` via `pgvector`/embeddings), unproven Skills alerts, readability metrics, and `skillGapSummary`.
   - **Step 3 (Groq Critique Layer)**: Enrich `mistakes`, actionable `beforeText -> afterText` `suggestions`, and `benchmark.aiExecutiveSummary`.
   - **Response Type**: Must strictly return `AtsComparisonResult` (`src/types/ats.ts`) including `overallScore`, `benchmark`, `categories`, `mistakes`, `keywordDetails`, `skillGapSummary`, `parseWarnings`, `sectionAudits`, `readability`, `parsedEntities`, `suggestions`, and `engineMeta: { mode: 'ai-backend', ... }`.

### E. Groq AI Proxy Endpoints (`src/services/aiService.ts`)
Frontend already sends JSON `{ provider: 'groq', model, ... }` to these three URLs:
1. `POST /ai/fix-latex` (`FixLatexAiRequest` -> `FixLatexAiResponse`):
   - System prompt instructs Groq (`llama-3.3-70b-versatile`) to return valid compile-ready LaTeX fixing the requested `issueTitle` on `filePath` around `targetLine` without stripping user facts.
   - Returns `{ mode: 'live', provider: 'groq', model, fixedSource, explanation, summary, latencyMs }`.
2. `POST /ai/optimize-ats` (`FixAtsAiRequest` -> `FixAtsAiResponse`):
   - Handles `target`: `'mistake' | 'suggestion' | 'keyword' | 'optimize-all'`.
   - Uses `targetKeyword`, `targetKeywordStatus`, `mistake`, `suggestion`, `missingKeywords`, `doc`, and `jobDescription` to return `{ updatedDoc, updatedLatexSource, summary, estimatedDelta }`.
3. `POST /ai/tailor-resume` (`TailorResumeAiRequest` -> `TailorResumeAiResponse`):
   - Receives `sourceDoc`, `jobDescription`, `targetRole`, and `model`.
   - Re-ranks existing bullets, strengthens summary alignment without inventing work history, rebuilds clean 1-page LaTeX structure, and returns `{ tailoredTitle, targetRole, tailoredDoc, changesSummary, estimatedScoreLiftPct }`.

### F. AI Interviewer Studio & Growth Analytics Endpoints (`src/services/interviewerService.ts`, `src/services/progressAnalyticsService.ts`)
1. `POST /ai/interviewer/questions` (`GenerateInterviewRequest` -> `{ questions: InterviewQuestionItem[] }`):
   - Receives `resumeCorpus`, optional `jobDescription`, `targetRole`, and `difficulty`. Returns 5 personalized resume-grounded technical & behavioral interview prompts + `idealKeyPoints` + `modelAnswer`.
2. `POST /ai/interviewer/evaluate` (`EvaluateInterviewTurnRequest` -> `EvaluateInterviewTurnResponse`):
   - Evaluates candidate spoken/typed response OR switches automatically to **AI Coach Mode** (`taughtByAi: true`, `speaker: 'coach'`) when `wantsTeachOrSkip` is true ("I don't know / nahi pata"), teaching a structured STAR/technical answer tailored to the user's stack and logging `weakTopic`.
3. `POST /api/interviewer/proctor-frame` *(Optional Backend Vision Upgrade)*:
   - Receives lightweight sampled webcam frames for multi-face / gaze-away Vision ML checks beyond browser `visibilitychange` + darkness detection (`useInterviewerMedia.ts`).
4. `GET /api/analytics/growth` & `POST /api/analytics/sessions`:
   - Persists completed `InterviewSessionSummary` rows + daily streak snapshots (`GrowthAnalyticsSnapshot`) rendered on Dashboard via `DashboardGrowthPanel`.

### G. Recommended Backend AI Architecture (Direct `groq-sdk` vs LangChain / RAG)
- **Use Direct `groq-sdk` + Function Tool Calling** instead of heavy LangChain orchestration: a 1–2 page resume + single JD fit completely inside Llama 3.3 70B's context window (`Direct Context Injection`), avoiding chunking errors where skills or work experience get split.
- **Keep Vector Search Targeted (`Supabase pgvector`)**: Use embeddings only where semantic similarity truly helps—matching phrasing variations inside ATS (`REST microservices` <-> `HTTP APIs`) or searching across a user's 20+ saved versions—without spinning up a separate vector database.

---

## 6. Security, Caching & Reliability Checklist for Backend
- **Never trust frontend-supplied facts blindly**: Enforce auth JWT check on every `/api/*` and `/ai/*` route before querying Groq or Supabase.
- **Auth Brute-Force Protection (`>7` Failed Attempts -> 3-Hour Lockout)**:
  - Frontend (`src/utils/loginRateLimit.ts` + `authApi.ts`) enforces 7-attempt tracking + 3-hour UI/local lockout (`HTTP 429`), and backend must enforce the true authoritative rate limit in **Redis / Upstash / PostgreSQL `auth_rate_limits`** keyed by both `(email, ip_address)` (`10,800s` TTL / `Retry-After` header) so clearing cookies or `localStorage` cannot bypass the block.
  - Pair rate limiting with progressive bot challenge (**Cloudflare Turnstile** after 4–5 failed attempts) + password hashing (Supabase Argon2/bcrypt) + audit logging (`auth_audit_logs`).
- **AI Rate Limiting**: e.g., 20 AI requests/min per `user_id` via Redis/Upstash or Postgres sliding window; return HTTP `429` with clear retry message (`AlertBanner` & `showToast` already display HTTP errors cleanly on frontend!).
- **Server-Side Prompt Caching**: Cache identical `fix-latex` and `ats/analyze` hashes in PostgreSQL `ats_reports` / Redis to minimize Groq token spend.
- **Sanitize HTML/LaTeX & Upload Validation**: Validate MIME magic bytes on `.pdf`/`.docx` uploads (don't rely only on filename extensions), enforce 5 MB upload ceiling, and reject password-protected/empty PDFs with HTTP `422`.

---

## 7. Quick Cutover Map (Frontend Files to Switch When Backend Is Live)
1. Set `VITE_AI_API_BASE_URL` & `VITE_TEMPLATES_API_URL` in `.env` -> `aiService.ts` and `templateService.ts` switch to Live mode automatically with **zero code edits**.
2. Replace `fakeBaseQuery` internals in:
   - `src/store/api/authApi.ts` -> Supabase Auth SDK / `/api/auth/*`
   - `src/services/resumeStorageService.ts` -> Supabase Postgres / `/api/resumes/*`
   - `src/store/api/atsApi.ts` -> `POST /api/ats/parse-upload` & `POST /api/ats/analyze`
3. Keep `PersistentCacheStore` & RTK Query cache invalidation tags intact so repeated navigation stays instant without redundant DB queries.

---

## 8. Advanced Career-Focused Features (Modern Resume, Cover Letter & ATS Roadmap)

Designed strictly for **resume building, cover letters, and ATS optimization** (excluding job portal scraping/auto-apply, chatbot widget, & multi-user live collaboration bloat):

1. **ATS-Integrated JD Role Tailoring (Truthful Versioning inside `/ats`)**:
   - Directly inside `AI ATS Checker`, after scoring the resume against a pasted JD, the user can apply tailored keyword fixes or create a role-specific child `resume_projects` copy where Groq (`llama-3.3-70b-versatile`) reorders bullets and sharpens summary alignment **strictly from facts already present in the user's resume** (no invented companies or fake metrics).
2. **JD-Targeted Cover Letter + Referral Outreach Pair**:
   - Clicking **"Cover Letter + Referral Note"** pairs the user's real resume achievements with the target JD's requirements, compiles `cover_letter.tex` matching the resume's typography, and drafts a crisp 4-line referral/outreach note.
3. **Real PDF Reading-Order & 1-Page Fit Guard (Server `pdflatex` + Parser Verification)**:
   - After compiling a resume PDF on the backend, extract reading-order text back out of the generated PDF to confirm two-column/custom templates don't scramble sentences in real recruiter ATS scanners, and warn if a single trailing line spills onto Page 2.
