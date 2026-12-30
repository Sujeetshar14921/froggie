# Froggie AI Smart Studio — Frontend

**Froggie AI Smart Studio** is a production React + TypeScript Single Page Application (SPA) for authoring multi-file LaTeX resumes and cover letters with real Tectonic PDF previews, auditing resumes against Job Descriptions (ATS), practicing multilingual AI mock interviews with proctoring, and tracking job application rounds.

> For the complete directory and file listing, see [FILE_STRUCTURE.md](./FILE_STRUCTURE.md).

---

## Table of Contents

1. [Features Overview](#features-overview)
2. [Tech Stack & Libraries](#tech-stack--libraries)
3. [Browser & Web APIs Used](#browser--web-apis-used)
4. [Architecture & Folder Structure](#architecture--folder-structure)
5. [State Management & Caching](#state-management--caching)
6. [Backend API Reference](#backend-api-reference)
7. [Routing, Auth Guards & Lazy Loading (`React.lazy` + `Suspense`)](#routing-auth-guards--lazy-loading-reactlazy--suspense)
8. [Error Handling & Recovery Architecture](#error-handling--recovery-architecture)
9. [Form Management](#form-management)
10. [Styling, Design System & SEO](#styling-design-system--seo)
11. [Environment Setup & Scripts](#environment-setup--scripts)

---

## Features Overview

| Feature Module | Route(s) | Capabilities |
| :--- | :--- | :--- |
| **Landing & Feedback** (`features/home`) | `/` | Editorial hero, scrolling capability marquee, 5-tool overview suite, workflow timeline, TeX architecture band, and star-rated categorized user feedback form. |
| **Workspace Dashboard** (`features/dashboard`) | `/dashboard` | Project library with `All Resumes`, `Recent Edits`, and `LaTeX Projects` filter tabs; search; `.zip` project import; PDF/ZIP export; duplicate/delete modals; and Growth Analytics panel (job pipeline summary, interview readiness progression, daily streak tracker). |
| **Multi-File LaTeX Studio** (`features/studio`) | `/resume` | Overleaf-style workspace with file tree (`sections/`, `assets/`, `.cls`/`.sty`/images), editor tabs, visual formatting toolbar, real Tectonic PDF compilation, interactive `pdfjs-dist` viewer (clickable links + dark-mode color invert), TeX build log parser, single-issue AI diagnostic fixer, undo/redo history (40 snapshots), autosave, and export (`PDF`, `DOCX`, `.tex`, `.zip`). |
| **Template Gallery** (`features/templates`) | `/templates` | Curated A4 Resume & Cover Letter gallery loaded from the backend (`/templates`) with live PDF thumbnail previews; launches pre-configured multi-file projects into the Studio. |
| **ATS Checker & JD Matcher** (`features/ats`) | `/ats` | Parses uploaded `.pdf`, `.docx`, `.tex`, `.txt` files or loads saved resumes; scores against pasted Job Descriptions; surfaces critical mistakes, section audits, keyword status grids (`matched`, `missing`, `partial`, `unproven`), bullet upgrades, AI resume tailoring, and AI cover letter generation. |
| **Voice & Video AI Interviewer** (`features/interviewer`) | `/interviewer` | Generates personalized interview rounds from a candidate's resume/JD across **11 languages** (`en-IN`, `en-US`, `hi-IN`, `es-ES`, `fr-FR`, `de-DE`, `ta-IN`, `te-IN`, `bn-IN`, `mr-IN`, `ja-JP`); supports voice + video or text mode, Speech-to-Text/Text-to-Speech, webcam proctor monitoring, live coaching/hint handling, and post-session evaluation saved to Growth Analytics. |
| **Job Pipeline & Scheduler** (`features/jobs`) | `/jobs` | 10-second inline Quick Log bar, Upcoming Schedule Radar with countdown badges & Google Calendar links, 4-column Kanban stage board (`Applied`, `Screen & OA`, `Interviews`, `Offers`, collapsible `Closed/Rejected`), detailed Timeline view with stage filter pills, quick round scheduler, and cleared-round next-step prompts. |
| **Froggie AI Copilot & Voice** (`features/copilot`) | Global drawer (`Ctrl+Shift+K`) | Hybrid RAG + Groq tool-calling assistant aware of every resume/cover letter, ATS score, interview weak topic, streak, and job tracker item; supports SSE streaming, Whisper voice commands, confirmation-gated destructive deletes, and direct navigation/actions. |
| **Authentication & OAuth** (`features/auth`) | `/login`, `/signup`, `/forgot-password`, `/auth/callback` | Email + password login/signup, Google OAuth redirect & callback exchange, email confirmation verification, password reset flow, server-synced login rate limiting, and `Remember Me` persistence (`localStorage` vs `sessionStorage`). |
| **Settings & Profile** (`features/settings`) | `/settings` | Profile & avatar editor, default AI interview voice language setting, theme toggle, and reason-captured account deletion flow. |

---

## Tech Stack & Libraries

### Core Dependencies (`package.json`)

| Package | Version | Role in Frontend |
| :--- | :--- | :--- |
| `react` & `react-dom` | `^19.0.0` | Component runtime, concurrent `Suspense`, `lazy` code splitting |
| `react-router-dom` | `^7.1.5` | Data router (`createBrowserRouter`), nested layouts, auth route guards, search param sync |
| `@reduxjs/toolkit` | `^2.5.1` | Global slices (`createSlice`) and RTK Query (`createApi` + `injectEndpoints`) |
| `react-redux` | `^9.2.0` | React bindings and typed `useAppDispatch` / `useAppSelector` hooks |
| `react-hook-form` | `^7.54.2` | Schema-free performant form state, validation, and nested `FormProvider` contexts |
| `pdfjs-dist` | `^6.5.438` | Client-side PDF page rendering to Canvas + clickable hyperlink hotspot extraction |

### Build & Styling Tooling

| Package | Version | Role |
| :--- | :--- | :--- |
| `typescript` | `^5.7.2` | Strict static typing (`strict`, `noUnusedLocals`, `noUnusedParameters`, `@/*` path alias) |
| `vite` | `^6.0.11` | Dev server, API proxy, ESM bundling, and manual chunk splitting |
| `@vitejs/plugin-react` | `^4.3.4` | Fast Refresh & JSX transform |
| `tailwindcss` | `^3.4.17` | Utility-first styling with custom light/dark Material-inspired botanical palette |
| `@tailwindcss/forms` | `^0.5.10` | Normalized baseline styling for form inputs, checkboxes, and selects |
| `postcss` & `autoprefixer` | `^8.4.49` / `^10.4.20` | CSS compilation pipeline |
| `vitest` | `^5.1.2` | Fast unit testing runner for pure utilities, parsers, and SEO helpers |

---

## Browser & Web APIs Used

Beyond npm packages, the frontend leverages native Web Platform APIs cleanly:

- **PDF Worker Rendering (`pdfjs-dist` + HTML Canvas):** Renders compiled base64 PDFs and template preview URLs cleanly to responsive `A4` canvases (`LatexPdfViewer.tsx`) and overlays normalized `mailto:`, `tel:`, and `https://` link hotspots.
- **Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition` & `speechSynthesis`):** Powers hands-free voice answers and spoken AI interviewer prompts across all 11 supported locales (`useInterviewerMedia.ts`).
- **MediaDevices & Canvas Analysis (`navigator.mediaDevices.getUserMedia`):** Streams candidate webcam audio/video during proctored mock rounds; analyzes Canvas pixel luminance/frame deltas to detect camera-off/dark/excessive-movement states, and uses the browser's experimental `FaceDetector` API when available (`ProctorCameraPanel.tsx`, `useInterviewerMedia.ts`).
- **Web Audio API (`AudioContext`):** Emits subtle audible warning chimes during proctor alerts.
- **Browser Visibility & Clipboard Events:** Tracks `visibilitychange`, `blur`, and paste events during proctored interviews to calculate integrity trust scores.
- **Web Crypto API (`crypto.subtle.digest('SHA-256')`):** Computes email hashes on the client to look up Gravatar profile images (`UserAvatar.tsx`).
- **File, Blob & Zip Utilities (`FileReader`, `Blob`, `URL.createObjectURL`):** Reads uploaded `.zip`/image/resume files, compresses avatars via offscreen `<canvas>`, and triggers client-side `PDF`, `DOCX`, `.tex`, and stored `.zip` downloads (`exportResume.ts`, `imageUpload.ts`).

---

## Architecture & Folder Structure

The codebase follows a **Feature-Based Architecture** split into three strict top-level layers inside `src/`:

```text
src/
├── main.tsx          # Entry mount point (#root)
├── index.css         # Tailwind base styles & animation keyframes
├── app/              # Application root wiring: App.tsx, router.tsx, store.ts, NotFoundPage.tsx
├── shared/           # Cross-feature reusable primitives only (api/, layout/, ui/, hooks/, utils/)
└── features/         # Self-contained business domains (auth, home, dashboard, studio, templates, ats, interviewer, jobs, settings)
```

### Design Conventions

1. **Path Alias (`@/`):** Configured in both `tsconfig.app.json` and `vite.config.ts` so `@/*` resolves cleanly to `src/*`.
2. **Co-located Feature Modules:** Every domain under `src/features/<feature>/` keeps its own `pages/`, `components/`, `api/`, `store/`, `utils/`, `constants/`, `types`, and public barrel `index.ts`.
3. **Single RTK Query Root (`baseApi`):** `src/shared/api/baseApi.ts` defines a single `createApi` store (`reducerPath: 'api'`). Each feature registers its endpoints independently using `baseApi.injectEndpoints(...)`.

---

## State Management & Caching

### 1. Redux Store (`src/app/store.ts`)

| Reducer Slice | Path | Responsibilities |
| :--- | :--- | :--- |
| `auth` | `features/auth/store/authSlice.ts` | Authenticated user object, login status, Gmail sign-in modal state, pending reset email |
| `editorUi` | `features/studio/store/editorUiSlice.ts` | Theme (`light`/`dark`), PDF invert mode, active/open file tabs, expanded folders, split pane ratios, zoom level, autosave state, global toast notifications |
| `resumeHistory` | `features/studio/store/resumeHistorySlice.ts` | Active document snapshot, undo/redo stacks (max 40 states), live `.tex` source, compiled PDF digest/base64 cache, parsed TeX diagnostics |
| `ats` | `features/ats/store/atsSlice.ts` | Selected/uploaded resume state, Job Description input, active result tabs, accepted/rejected suggestions, baseline score delta tracking |
| `ai` | `features/studio/store/aiSlice.ts` | Active Groq model preference (`qwen/qwen3.8-27b`, `openai/gpt-oss-20b`, `openai/gpt-oss-120b`), last LaTeX AI fix banner, fixed ATS issue IDs |
| `api` (`baseApi`) | `shared/api/baseApi.ts` | Normalized RTK Query cache across tags: `Resume`, `ResumeList`, `LatexCompile`, `AtsMatch`, `ServerTemplates`, `GrowthAnalytics`, `Jobs` |

### 2. HTTP Client & Token Refresh (`src/shared/api/apiClient.ts`)

- **`apiFetchJson` & `apiUploadFormData`:** Automatically resolve `VITE_API_BASE_URL`, attach `Authorization: Bearer <accessToken>`, parse structured JSON errors into `ApiHttpError` (`status`, `code`, `rateLimit`, `retryAfterSeconds`), and handle HTTP `204` responses.
- **Proactive & Reactive Refresh:** Automatically calls `POST /api/auth/refresh` when the token is within 45 seconds of expiry or upon a `401` response (coalescing parallel callers behind a shared `refreshPromise`). If refresh fails, it clears storage and triggers `registerUnauthorizedHandler` (dispatching `signOut()` + `baseApi.util.resetApiState()`).

### 3. Client Caching & Deduplication (`src/shared/utils/cacheManager.ts`)

- **`PersistentCacheStore` + `fnv1aHash`:** Caches deterministic results with configurable TTL and max entries for LaTeX compilations (`resumeStorageService.ts`), AI LaTeX fixes (`latexAiService.ts`), and server templates (`templateService.ts`).
- **`dedupeRequest`:** Coalesces simultaneous identical in-flight async calls (such as React StrictMode double mounts or multi-pane compile requests) into a single network request.

---

## Backend API Reference

All requests default to `VITE_API_BASE_URL` (in local dev, `vite.config.ts` proxies `/api`, `/ai`, `/templates`, `/admin`, and `/health` to `http://localhost:4000`).

### Authentication & Feedback (`authApi.ts`, `feedbackApi.ts`, `apiClient.ts`, `AppLayout.tsx`)

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/auth/login-status` | `GET` | Fetch server login rate-limit & Turnstile requirement status |
| `/api/auth/login` | `POST` | Authenticate with email, password, and optional Turnstile token |
| `/api/auth/google/url` | `GET` | Get Google OAuth consent redirect URL |
| `/api/auth/oauth/callback` | `POST` | Exchange OAuth code/tokens for a backend user session |
| `/api/auth/signup` | `POST` | Register a new account and dispatch confirmation email |
| `/api/auth/resend-confirmation` | `POST` | Resend signup verification email |
| `/api/auth/confirm-email` | `POST` | Confirm signup email token/hash |
| `/api/auth/forgot-password` | `POST` | Send password reset link email |
| `/api/auth/reset-password` | `POST` | Apply new password using reset token/hash |
| `/api/auth/refresh` | `POST` | Refresh expired JWT session using `refreshToken` |
| `/api/auth/me` | `GET` | Verify current session & sync user profile on layout mount |
| `/api/auth/preferences` | `PATCH` | Save user preferences (theme, notifications, `aiLanguage`) |
| `/api/auth/profile` | `PATCH` | Update display name, avatar URL, and profile bio/links |
| `/api/auth/logout` | `POST` | Invalidate backend session |
| `/api/auth/account` | `DELETE` | Delete user account with cancellation reason |
| `/api/auth/feedback` | `POST` | Submit landing-page user feedback (supports guest submissions) |

### Studio, LaTeX & Templates (`studioApi.ts`, `templatesApi.ts`)

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/resumes` | `GET` / `POST` | List user projects or create a resume / cover letter document |
| `/api/resumes/:id` | `GET` / `PATCH` / `DELETE` | Load, update, or delete a specific multi-file project |
| `/api/resumes/import-zip` | `POST` | Upload and extract an Overleaf-compatible `.zip` project archive |
| `/api/resumes/:id/duplicate` | `POST` | Clone an existing resume project |
| `/api/resumes/:id/save-version` | `POST` | Save a timestamped version snapshot copy |
| `/api/latex/compile` | `POST` | Compile multi-file `.tex`/`.cls`/assets via Tectonic and return base64 PDF + logs |
| `/templates` | `GET` | Fetch available resume and cover letter templates |
| `/templates/:id/preview.pdf` | `GET` | Stream template PDF preview rendered inside `TemplateThumbnail` |

### ATS, AI Services, Interviewer & Jobs (`atsApi.ts`, `interviewerApi.ts`, `jobsApi.ts`, `analyticsApi.ts`)

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/ats/analyze` | `POST` | Run JD vs. resume ATS scoring, keyword matrix, and section audit |
| `/api/ats/parse-upload` | `POST` | Extract text from uploaded `.pdf`, `.docx`, `.tex`, or `.txt` files (max 5 MB) |
| `/ai/fix-latex` | `POST` | AI single-issue fix for a broken line/diagnostic in LaTeX source |
| `/ai/optimize-ats` | `POST` | AI fix for a specific ATS mistake, suggestion, missing keyword, or full pass |
| `/ai/tailor-resume` | `POST` | Generate a JD-tailored resume copy |
| `/ai/generate-cover-letter` | `POST` | Generate a tailored LaTeX cover letter from resume + JD |
| `/ai/interviewer/questions` | `POST` | Parse resume/JD profile and generate structured mock interview questions |
| `/ai/interviewer/evaluate` | `POST` | Evaluate candidate answer, return score, verdict, coaching feedback & next step |
| `/api/ai/copilot` & `/api/ai/copilot/stream` | `POST` | Context-aware Hybrid RAG + tool-calling Copilot JSON & SSE streaming assistant |
| `/api/ai/copilot/confirm` | `POST` | Explicit user confirmation endpoint for destructive Copilot tool requests |
| `/api/ai/transcribe` | `POST` | Multipart voice command audio transcription via Groq Whisper (`whisper-large-v3-turbo`) |
| `/api/ai/rag/search` & `/api/ai/rag/reindex` | `POST` | Hybrid `pgvector` + Postgres FTS workspace search and full workspace sync |
| `/api/jobs` | `GET` / `POST` | Fetch jobs + pipeline summary, or log a new job application |
| `/api/jobs/:jobId` | `PATCH` / `DELETE` | Update job status/details or remove an application |
| `/api/jobs/:jobId/rounds` | `POST` | Schedule a new interview round (`scheduledAt`, `meetingUrl`, `notes`) |
| `/api/jobs/:jobId/rounds/:roundId` | `PATCH` | Update round progress (`scheduled`, `cleared`, `pending_result`, `failed`, `cancelled`) |
| `/api/analytics/growth` | `GET` | Fetch streaks, interview readiness history, and resume improvement stats |
| `/api/analytics/practice` | `POST` | Log daily `resume-edit` or `ats-fix` activity |
| `/api/analytics/sessions` | `POST` | Record completed AI mock interview metrics & transcripts |

---

## Routing, Auth Guards & Lazy Loading (`React.lazy` + `Suspense`)

### Router Structure (`src/app/router.tsx`)

- **`createBrowserRouter`** nests all routes under `<AppLayout />` (`shared/layout/AppLayout.tsx`), which keeps theme classes (`dark` on `<html>`), route SEO tags (`applyRouteSeo`), background `/api/auth/me` verification, the lazy Gmail modal, and global `ToastBanner` active.
- **`RequireAuth` Guard:** Wraps `/dashboard`, `/settings`, `/interviewer`, `/jobs`, `/ats`, `/resume`, and `/templates`. Checks Redux `isAuthenticated` + `user` **and** validates `readStoredAuthBundle()?.session.accessToken`. Unauthenticated users are redirected to `/login?redirect=<originalPath>`.
- **`RootRedirect` (`/`)**: Inspects URL query/hash parameters (`code`, `token_hash`, `access_token`, `error`) so OAuth or email verification links landing on `/` seamlessly forward to `/auth/callback` while normal traffic loads `HomePage`.

### Code Splitting & Lazy Loading Inventory

| Location | Lazy Component(s) | Suspense Fallback | Purpose |
| :--- | :--- | :--- | :--- |
| `app/router.tsx` | All 12 page routes (`LazyHomePage`, `LazyDashboardPage`, `LazyTemplatesPage`, `LazyResumeEditorPage`, `LazyAtsCheckerPage`, `LazySettingsPage`, `LazyAiInterviewerPage`, `LazyJobsPage`, `LazyLoginPage`, `LazySignupPage`, `LazyForgotPasswordPage`, `LazyAuthCallbackPage`) | `<MinimalSpinnerFallback />` | Keeps initial landing bundle lean; downloads heavy studio/PDF/ATS bundles only when navigated to |
| `shared/layout/AppLayout.tsx` | `LazyGmailLoginModal` | `null` | Loads auth prompt modal only when opened |
| `features/studio/pages/ResumeEditorPage.tsx` | `LazyGuestAuthModal` | `null` | Defers guest export auth modal until export is clicked without login |
| `features/studio/components/TopToolbar.tsx` | `LazyAtsScorePopover` | Animated skeleton placeholder (`animate-pulse`) | Loads live ATS quick-score popover on toolbar click only |
| `features/ats/pages/AtsCheckerPage.tsx` | `LazyAtsPreviewPanel`, `LazyGuestAuthModal` | `<MinimalSpinnerFallback fullscreen={false} />` / `null` | Splits heavy `LatexPdfViewer` preview chunk away from initial ATS input load |

Additional build-level chunk splitting is configured in `vite.config.ts` (`vendor`, `state`, `forms`, and `pdf` manual chunks).

---

## Error Handling & Recovery Architecture

Froggie uses a layered strategy so localized failures do not crash the user's unsaved work:

1. **Router Chunk / Crash Fallback (`RouteErrorFallback` in `src/app/router.tsx`):**
   Configured as `errorElement` on the root route to catch failed dynamic chunk imports or uncaught router errors, offering a clean `"Reload Page"` recovery UI.
2. **React Class `ErrorBoundary` (`src/shared/ui/ErrorBoundary.tsx`):**
   - **Global Root Wrap (`app/App.tsx`):** Last-resort page-level fallback (`variant="page"`).
   - **Page Boundaries:** Every workspace page (`DashboardPage`, `ResumeEditorPage`, `AtsCheckerPage`, `AiInterviewerPage`, `JobsPage`, `SettingsPage`, `TemplatesPage`) is wrapped in `<ErrorBoundary>`.
   - **Isolated Sub-Pane Boundaries (`variant="pane"`):** Critical studio and preview widgets (`ResumeEditorPage.tsx` around `LatexEditorPanel`, `PreviewPane.tsx` around `LatexPdfViewer`, `AtsCheckerPage.tsx` inputs, and `AtsPreviewPanel.tsx`) use nested boundaries with `resetKeys` (e.g., `[activeFilePath]`, `[compiledPdfBase64, zoom, invertPdfPreview, entryFile, present.template]`, or `[doc.id, doc.updatedAt]`) so switching files or editing data automatically recovers a crashed pane without taking down the whole view.
3. **404 Not Found Route (`*`):** Unmatched URLs render `src/app/NotFoundPage.tsx` with the interactive `FrogMascot` and safe navigation shortcuts back to valid app pages.
4. **API & Async Error Surfacing:**
   - Network failures throw `ApiHttpError`, which RTK endpoints convert via `normalizeApiError` / `toRtkError`.
   - `ToastBanner` displays non-blocking success/warning/error alerts, while inline `<AlertBanner role="alert">` surfaces actionable form, auth, and LaTeX compilation messages.
   - Permanent `401` errors trigger automatic sign-out and full RTK cache reset via `baseApi.util.resetApiState()`.

---

## Form Management

Forms are chosen pragmatically by complexity:

- **`react-hook-form` (`useForm`, `FormProvider`, `useFormContext`):**
  - **Authentication Forms:**
    - `LoginPage.tsx`: `useForm<LoginFormValues>` managing email, password validation, and `rememberMe`, paired with `watch('email')` debounced server rate-limit lookup (`/api/auth/login-status`).
    - `SignupPage.tsx`: `useForm<SignupFormValues>` with required/pattern validation (`fullName`, `email`, `password`).
    - `ForgotPasswordPage.tsx`: Dual isolated `useForm` instances (`emailForm` for requesting reset email and `resetForm` for validating new password + confirm password match).
  - **ATS Checker (`AtsCheckerPage.tsx` + `AtsInputsPanel.tsx`):**
    - Wraps the workspace in `<FormProvider {...methods}>` (`useForm<AtsFormValues>`) so `AtsInputsPanel` binds cleanly via `useFormContext` and syncs Job Description text (`watch('jobDescription')`) into Redux and RTK Query triggers.
- **Controlled React State Forms:**
  - Compact modal/inline forms (`HomeFeedbackSection`, `JobQuickAddBar`, `JobFormModal`, `ScheduleRoundModal`, `ProfileEditorCard`, `DeleteAccountModal`, `InterviewSetupLobby`) use lightweight controlled React state with direct client validation and loading/error states.

---

## Styling, Design System & SEO

- **Design Tokens (`tailwind.config.js`):** Botanical light (`#F4FCF0` surface, `#006B2C` primary) and dark (`#0E150F` surface, `#62DF7D` primary) color tokens powered by CSS `darkMode: 'class'`.
- **Typography:** `Mulish` (display/headings), `Instrument Sans` (body/UI labels), and `Source Code Pro` (LaTeX editor & diagnostics).
- **Persistence:** User theme (`froggie_theme_v1`) and PDF dark-mode invert preference (`froggie_invert_pdf_v1`) persist in `localStorage` via `editorUiSlice.ts` and sync `document.documentElement.classList.toggle('dark', ...)`.
- **SEO & Metadata (`src/shared/utils/seo.ts` & `index.html`):** Static JSON-LD / Open Graph metadata in `index.html`, plus dynamic per-route `document.title`, `<meta name="description">`, `robots`, canonical URL, and OG tag updates via `applyRouteSeo(pathname)` on navigation.

---

## Environment Setup & Scripts

### 1. Environment Variables

Copy `.env.example` to `.env` and configure the backend base URL:

```env
VITE_API_BASE_URL=http://localhost:4000
```

Optional overrides supported by `.env.example`:
- `VITE_AI_API_BASE_URL`
- `VITE_TEMPLATES_API_URL`
- `VITE_GROWTH_ANALYTICS_API_URL`

### 2. Commands

Run inside `froggie-frontend/`:

```bash
# Install dependencies
npm install

# Start Vite dev server (proxies /api, /ai, /templates, /admin, /health -> localhost:4000)
npm run dev

# Run unit tests once (Vitest)
npm run test

# Run strict TypeScript type-checking
npm run typecheck

# Typecheck and create production bundle in dist/
npm run build

# Preview production build locally
npm run preview
```

### 3. Deployment Notes

- [vercel.json](./vercel.json) configures SPA fallback rewrites (`/(.*) -> /index.html`) so client-side routes like `/resume`, `/ats`, and `/auth/callback` resolve correctly on hard refresh.
- Output directory for static hosting is `dist/`.
