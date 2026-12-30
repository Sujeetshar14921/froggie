# Froggie AI Smart Studio — Frontend Architecture

Built with **React 19**, **TypeScript**, **Vite**, **Tailwind CSS**, and **Redux Toolkit / RTK Query**.

## Folder Structure (Feature-Based)

```text
src/
├── main.tsx               # React root mount
├── index.css              # Tailwind & design system styles
├── app/                   # App bootstrap: App.tsx, router.tsx, store.ts, NotFoundPage.tsx
├── shared/                # Cross-feature primitives only
│   ├── api/               # apiClient.ts & single baseApi.ts (RTK Query root)
│   ├── layout/            # AppLayout.tsx, WorkspaceShell.tsx, WorkspaceNavbar.tsx
│   ├── ui/                # Button, FroggieLogo, UserAvatar, ToastBanner, ErrorBoundary, ...
│   ├── hooks/             # useClickOutside, useKeyboardShortcuts
│   └── utils/             # cn, seo, cacheManager
└── features/              # Self-contained business domains
    ├── auth/              # Login, Signup, Forgot Password, OAuth Callback, authSlice, authApi
    ├── home/              # Landing sections, feedbackApi, HomePage
    ├── dashboard/         # Analytics, resume library cards, analyticsApi, DashboardPage
    ├── studio/            # Multi-file LaTeX IDE, Tectonic PDF viewer, AI diagnostics, history
    ├── templates/         # A4 template gallery, server template loader, templatesApi
    ├── ats/               # ATS matcher, keyword & section audits, AI resume tailoring
    ├── interviewer/       # Multilingual voice/video mock interviewer & proctor media hook
    ├── jobs/              # Job pipeline Kanban board, timeline list, round scheduler
    └── settings/          # Profile editor, AI language preferences, account deletion
```

## Architecture Conventions

1. **Path Alias (`@/`):** `@/*` maps directly to `src/*` (configured in `tsconfig.app.json` and `vite.config.ts`).
2. **Single API Store:** `src/shared/api/baseApi.ts` holds the root RTK Query instance. Each feature injects its own endpoints via `baseApi.injectEndpoints(...)`.
3. **Co-located Ownership:** Each feature owns its `pages/`, `components/`, `api/`, `store/`, `utils/`, `constants/`, and `types`.
4. **Scripts:**
   - `npm run dev` — start Vite dev server
   - `npm run typecheck` — run `tsc -b --noEmit`
   - `npm run build` — typecheck + production Vite bundle
