import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { UserAvatar } from '../components/common/UserAvatar';
import { FroggieLogo } from '../components/resume/FroggieLogo';
import { useAppDispatch, useAppSelector } from '../store';
import { useSubmitFeedbackMutation } from '../store/api/authApi';
import { showToast, toggleTheme } from '../store/slices/editorUiSlice';
import { cn } from '../utils/cn';

const HOME_FEATURES = [
  {
    id: 'studio',
    number: '01',
    icon: 'edit_document',
    label: 'Multi-File LaTeX IDE',
    tagline: 'Real Tectonic compilation with Overleaf-style editing',
    description:
      'Write clean multi-file resumes or drop your Overleaf .zip. Format visually, fix individual log errors with AI, invert PDF colors in dark mode, and export to PDF, DOCX, or .tex.',
    ctaLabel: 'Open LaTeX Studio',
    ctaTo: '/resume',
    highlights: ['Tectonic PDF Engine', 'Overleaf .zip Import', 'Single-Issue AI Fix'],
  },
  {
    id: 'templates',
    number: '02',
    icon: 'palette',
    label: '30+ A4 LaTeX Templates',
    tagline: 'Curated Resume & Cover Letter systems engineered for clarity',
    description:
      'Pick a modern, executive, minimalist, or photo-ready A4 template before writing a single macro. Every layout separates content cleanly from styling.',
    ctaLabel: 'Browse Templates',
    ctaTo: '/templates',
    highlights: ['Resume & Cover Letter', 'Avatar Auto-Fit', 'Print-Ready A4'],
  },
  {
    id: 'ats',
    number: '03',
    icon: 'fact_check',
    label: 'AI ATS & JD Matcher',
    tagline: 'Audit compliance, missing keywords, and measurable impact',
    description:
      'Upload a PDF/DOCX/LaTeX or pick a saved resume, paste any Job Description, get an honest score breakdown, upgrade weak bullets, and tailor your resume.',
    ctaLabel: 'Check ATS Score',
    ctaTo: '/ats',
    highlights: ['JD Keyword Diff', 'Impact Upgrades', 'Tailored Cover Letter'],
  },
  {
    id: 'interviewer',
    number: '04',
    icon: 'record_voice_over',
    label: 'Voice AI Interviewer',
    tagline: 'Resume-based mock rounds in 11 languages with trust guard',
    description:
      'Practice spoken or text interviews tailored directly from your resume projects. Switch AI voice language in Settings and review detailed model-answer transcripts.',
    ctaLabel: 'Start Mock Interview',
    ctaTo: '/interviewer',
    highlights: ['Voice + Text', '11 Languages', 'Webcam Proctor Guard'],
  },
  {
    id: 'jobs',
    number: '05',
    icon: 'work',
    label: 'Job Pipeline & Streaks',
    tagline: 'Schedule interview rounds and track your daily momentum',
    description:
      'Log applied companies, schedule technical/HR rounds with calendar quick-picks, visualize interview readiness growth, and protect your LeetCode-style practice streak.',
    ctaLabel: 'Open Job Tracker',
    ctaTo: '/jobs',
    highlights: ['Round Scheduler', 'Readiness Graph', 'Circular Dot Streaks'],
  },
] as const;

const MARQUEE_ITEMS = [
  'Real Tectonic PDF Compiler',
  'Overleaf .zip Archive Import',
  'Overleaf-Style Format Toolbar',
  'Single-Issue AI LaTeX Fix',
  'Dark Mode PDF Invert',
  '30+ Curated A4 Templates',
  'Auto Portrait Avatar Fit',
  'Zero-Hallucination ATS Audit',
  'JD Resume Tailoring & Cover Letters',
  '11-Language Voice Mock Interviewer',
  'Webcam Trust Guard',
  'Job Round Scheduler & Streaks',
];

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Compose or Import',
    detail:
      'Pick from 30+ ATS-tested A4 templates or drop an existing Overleaf .zip archive straight into the multi-file IDE.',
    to: '/templates',
    linkLabel: 'Pick a layout',
  },
  {
    num: '02',
    title: 'Audit Against JD',
    detail:
      'Match your resume against any job description, inspect missing keywords, and upgrade weak bullets with measurable impact.',
    to: '/ats',
    linkLabel: 'Run ATS check',
  },
  {
    num: '03',
    title: 'Practice Out Loud',
    detail:
      'Take a personalized voice + video mock interview generated from your own projects, coached in real time.',
    to: '/interviewer',
    linkLabel: 'Start mock round',
  },
  {
    num: '04',
    title: 'Track Every Round',
    detail:
      'Schedule upcoming interview rounds, monitor your readiness trend, and maintain your daily practice streak.',
    to: '/jobs',
    linkLabel: 'Open job tracker',
  },
];

const FEEDBACK_CATEGORIES = [
  { id: 'general', label: 'General' },
  { id: 'latex', label: 'LaTeX Studio' },
  { id: 'ats', label: 'ATS Checker' },
  { id: 'interviewer', label: 'AI Interviewer' },
  { id: 'feature', label: 'Feature Idea' },
  { id: 'bug', label: 'Bug Report' },
] as const;

export function HomePage() {
  const dispatch = useAppDispatch();
  const theme = useAppSelector((state) => state.editorUi.theme);
  const { isAuthenticated, user } = useAppSelector((state) => state.auth);
  const [submitFeedback, { isLoading: isSubmittingFeedback }] = useSubmitFeedbackMutation();

  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackCategory, setFeedbackCategory] = useState<string>('general');
  const [feedbackName, setFeedbackName] = useState(() => user?.name ?? '');
  const [feedbackEmail, setFeedbackEmail] = useState(() => user?.email ?? '');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const handleFeedbackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmittingFeedback) return;
    if (feedbackMessage.trim().length < 3) {
      setFeedbackError('Please share at least a few words of feedback.');
      return;
    }
    setFeedbackError(null);
    try {
      const res = await submitFeedback({
        rating: feedbackRating,
        category: feedbackCategory,
        ...(feedbackName.trim() ? { name: feedbackName.trim() } : {}),
        ...(feedbackEmail.trim() ? { email: feedbackEmail.trim() } : {}),
        message: feedbackMessage.trim(),
      }).unwrap();
      setFeedbackSubmitted(true);
      setFeedbackMessage('');
      dispatch(showToast({ message: res.message || 'Thank you for your feedback!', variant: 'success' }));
    } catch (err) {
      const msg =
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to send feedback right now.';
      setFeedbackError(msg);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface overflow-x-clip">
      {/* Frosted Minimal Header */}
      <header className="sticky top-0 z-40 border-b border-light-outline-variant/55 dark:border-dark-outline-variant/55 bg-light-surface/80 dark:bg-dark-surface/80 backdrop-blur-md">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex-1 flex items-center justify-start min-w-0">
            <FroggieLogo to="/" className="hidden sm:flex" />
            <FroggieLogo to="/" compact className="flex sm:hidden" />
          </div>

          <nav
            aria-label="Primary landing navigation"
            className="flex items-center justify-center gap-4 sm:gap-8 shrink-0 font-label text-[12px] sm:text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
          >
            <a
              href="#features"
              className="font-semibold text-light-primary dark:text-dark-primary whitespace-nowrap transition-colors"
            >
              Features
            </a>
            <a
              href="#workflow"
              className="whitespace-nowrap hover:text-light-primary dark:hover:text-dark-primary transition-colors"
            >
              Workflow
            </a>
            <a
              href="#feedback"
              className="whitespace-nowrap hover:text-light-primary dark:hover:text-dark-primary transition-colors"
            >
              Feedback
            </a>
          </nav>

          <div className="flex-1 flex items-center justify-end gap-1.5 sm:gap-2.5 min-w-0">
            <Button
              variant="icon"
              icon={theme === 'dark' ? 'light_mode' : 'dark_mode'}
              aria-label="Toggle light and dark mode"
              onClick={() => dispatch(toggleTheme())}
            />

            {isAuthenticated && user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 sm:gap-2 pl-1.5 pr-2.5 sm:pr-3.5 py-1 rounded-full border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container hover:border-light-primary dark:hover:border-dark-primary transition-colors font-label text-label-sm sm:text-label-md"
              >
                <UserAvatar user={user} size="xs" />
                <span className="hidden sm:inline">Dashboard</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-[12px] sm:text-label-md font-semibold hover:opacity-95 shadow-sm transition-opacity whitespace-nowrap"
              >
                <span>Login</span>
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* 1. Hero Section — Asymmetric Editorial Split + Hopping Cute Frog */}
        <section className="relative pt-10 pb-16 sm:pt-14 sm:pb-24 lg:pt-20 lg:pb-28 overflow-hidden">
          {/* Soft Pond Glows */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 -left-24 w-[460px] h-[460px] rounded-full bg-emerald-400/15 dark:bg-emerald-500/12 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-12 right-0 w-[520px] h-[520px] rounded-full bg-teal-300/15 dark:bg-teal-500/10 blur-3xl"
          />

          <div className="relative max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-6 flex flex-col items-start gap-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 dark:bg-emerald-400/10">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="font-label text-label-sm font-semibold text-emerald-800 dark:text-emerald-300 tracking-wide">
                  Froggie — AI Smart Studio
                </span>
              </div>

              <h1 className="font-display text-[38px] sm:text-[48px] lg:text-[56px] font-bold leading-[1.06] tracking-[-0.03em] text-light-on-surface dark:text-dark-on-surface">
                Craft resumes that{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 via-teal-600 to-green-500 dark:from-emerald-400 dark:via-teal-300 dark:to-lime-300">
                  leap past ATS.
                </span>
              </h1>

              <p className="font-body text-[16px] sm:text-[17px] leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xl">
                Write modular LaTeX with real Tectonic PDF previews, score against job descriptions, practice voice AI mock interviews across 11 languages, and track every hiring round in one serene workspace.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/resume"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg font-semibold shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all"
                >
                  <span>Open LaTeX Studio</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    arrow_outward
                  </span>
                </Link>

                <Link
                  to="/templates"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary font-label text-label-lg transition-colors"
                >
                  <span>Browse Templates</span>
                </Link>

                {!isAuthenticated ? (
                  <Link
                    to="/signup"
                    className="px-3 py-2 font-label text-label-md text-light-primary dark:text-dark-primary hover:underline underline-offset-4"
                  >
                    Create free account →
                  </Link>
                ) : null}
              </div>

              {/* Open Hairline Metric Strip (No Cards) */}
              <div className="w-full max-w-lg pt-4 border-t border-light-outline-variant/65 dark:border-dark-outline-variant/65 grid grid-cols-3 divide-x divide-light-outline-variant/60 dark:divide-dark-outline-variant/60">
                <div className="pr-4">
                  <div className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
                    Tectonic
                  </div>
                  <div className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Real A4 PDF Engine
                  </div>
                </div>
                <div className="px-4">
                  <div className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
                    30+
                  </div>
                  <div className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Curated Layouts
                  </div>
                </div>
                <div className="pl-4">
                  <div className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
                    11
                  </div>
                  <div className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Interview Languages
                  </div>
                </div>
              </div>
            </div>

            {/* Hero Right Visual — Floating 3D Folders Illustration */}
            <div className="lg:col-span-6 relative flex items-center justify-center py-4 lg:py-0">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute w-[320px] h-[320px] sm:w-[400px] sm:h-[400px] rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.22),rgba(132,204,22,0.10)_55%,transparent_75%)] blur-2xl"
              />
              <div className="relative flex flex-col items-center">
                <img
                  src="/hero-folder-3d.png"
                  alt="Froggie multi-file LaTeX resume organization"
                  width={626}
                  height={626}
                  className="froggie-float-slow w-full max-w-[330px] sm:max-w-[410px] lg:max-w-[450px] h-auto object-contain drop-shadow-[0_24px_38px_rgba(16,185,129,0.22)] select-none"
                />
                <div
                  aria-hidden="true"
                  className="w-48 sm:w-56 h-3 -mt-2 rounded-full bg-emerald-950/15 dark:bg-black/40 blur-md"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 2. Continuous Fluid Capability Marquee Strip */}
        <section
          aria-label="Froggie capabilities"
          className="border-y border-light-outline-variant/65 dark:border-dark-outline-variant/65 bg-light-surface-container-low/55 dark:bg-dark-surface-container-low/40 py-3.5 overflow-hidden"
        >
          <div className="froggie-marquee-track items-center gap-8 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
              <span key={`${item}-${idx}`} className="inline-flex items-center gap-3 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/80" aria-hidden="true" />
                <span>{item}</span>
              </span>
            ))}
          </div>
        </section>

        {/* 3. Full-Width Horizontal Features Suite (Zero Cards!) */}
        <section id="features" className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="max-w-2xl mb-12">
            <span className="font-label text-label-sm uppercase tracking-[0.18em] text-light-primary dark:text-dark-primary">
              The Complete Suite
            </span>
            <h2 className="font-display text-[30px] sm:text-[38px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface mt-2 leading-tight">
              Five focused tools flowing together.
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-2.5">
              Every tool across your resume, interview, and job tracking workflow in one unified horizontal suite.
            </p>
          </div>

          <div className="w-full divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60 border-y border-light-outline-variant/60 dark:border-dark-outline-variant/60">
            {HOME_FEATURES.map((feat) => (
              <div
                key={feat.id}
                className="group relative grid grid-cols-1 lg:grid-cols-12 items-start lg:items-center gap-4 lg:gap-8 py-6 sm:py-7 px-3 sm:px-4 hover:bg-light-primary/[0.03] dark:hover:bg-dark-primary/[0.04] transition-colors"
              >
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-4 bottom-4 w-[3px] rounded-full bg-transparent group-hover:bg-light-primary dark:group-hover:bg-dark-primary transition-colors"
                />

                {/* Left: Index + Icon + Tool Name */}
                <div className="lg:col-span-4 flex items-start gap-3.5 min-w-0">
                  <span className="font-mono text-[12px] font-semibold text-light-primary dark:text-dark-primary pt-1 shrink-0">
                    {feat.number}
                  </span>
                  <span className="w-9 h-9 rounded-xl bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      {feat.icon}
                    </span>
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface leading-snug">
                      {feat.label}
                    </h3>
                    <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                      {feat.tagline}
                    </p>
                  </div>
                </div>

                {/* Middle: Full-Width Description + Highlights */}
                <div className="lg:col-span-6 flex flex-col gap-2 min-w-0 pl-7 lg:pl-0">
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    {feat.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-label text-light-on-surface-variant/85 dark:text-dark-on-surface-variant/85">
                    {feat.highlights.map((h) => (
                      <span key={h} className="inline-flex items-center gap-1.5">
                        <span className="w-1 h-1 rounded-full bg-emerald-500" aria-hidden="true" />
                        {h}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Right: Direct Action Link */}
                <div className="lg:col-span-2 flex lg:justify-end pl-7 lg:pl-0 shrink-0">
                  <Link
                    to={feat.ctaTo}
                    className="inline-flex items-center gap-1.5 font-label text-label-md font-semibold text-light-primary dark:text-dark-primary hover:underline underline-offset-4 whitespace-nowrap"
                  >
                    <span>{feat.ctaLabel}</span>
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Horizontal Open Editorial Workflow Timeline (Zero Cards!) */}
        <section
          id="workflow"
          className="border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 py-16 sm:py-24 bg-light-surface-container-low/35 dark:bg-dark-surface-container-low/25"
        >
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-12">
              <div>
                <span className="font-label text-label-sm uppercase tracking-[0.18em] text-light-primary dark:text-dark-primary">
                  Seamless Career Rhythm
                </span>
                <h2 className="font-display text-[28px] sm:text-[36px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface mt-2">
                  From blank page to offer day.
                </h2>
              </div>
              <Link
                to="/resume"
                className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline underline-offset-4"
              >
                Launch workspace →
              </Link>
            </div>

            <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-8">
              <div
                aria-hidden="true"
                className="hidden lg:block absolute top-7 left-6 right-12 border-t border-dashed border-emerald-500/45"
              />

              {WORKFLOW_STEPS.map((step) => (
                <div key={step.num} className="relative flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <span className="relative z-10 inline-flex items-center justify-center w-14 h-14 rounded-full bg-light-surface dark:bg-dark-surface border border-emerald-500/40 font-mono text-title-md font-bold text-light-primary dark:text-dark-primary">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface pt-1">
                    {step.title}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                    {step.detail}
                  </p>
                  <Link
                    to={step.to}
                    className="inline-flex items-center gap-1 font-label text-label-sm font-semibold text-light-primary dark:text-dark-primary hover:underline underline-offset-4 mt-auto pt-1"
                  >
                    <span>{step.linkLabel}</span>
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Deep Botanical Architecture Band */}
        <section className="relative bg-[#0B170F] text-[#E6F2E4] py-16 sm:py-24 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 top-0 w-96 h-96 rounded-full bg-emerald-500/15 blur-3xl"
          />

          <div className="relative max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 flex flex-col gap-4">
              <span className="font-label text-label-sm uppercase tracking-[0.18em] text-emerald-400">
                Real TeX Architecture
              </span>
              <h2 className="font-display text-[30px] sm:text-[38px] font-bold leading-tight tracking-tight">
                Zero HTML guesswork. True print-grade typography.
              </h2>
              <p className="font-body text-body-md text-[#B7C8B4] leading-relaxed max-w-xl">
                Unlike web-only resume builders that break margins when exported, Froggie compiles multi-file <span className="font-mono text-emerald-300">.tex</span>, <span className="font-mono text-emerald-300">.cls</span>, and portrait images through Tectonic — pinpointing exact log errors so you can fix them in one click.
              </p>

              <div className="pt-4 mt-2 border-t border-white/10 grid grid-cols-3 gap-4 max-w-md">
                <div>
                  <div className="font-display text-title-lg font-bold text-white">A4 Exact</div>
                  <div className="font-body text-[12px] text-[#98AE95]">Print-faithful PDF</div>
                </div>
                <div>
                  <div className="font-display text-title-lg font-bold text-white">.zip Ready</div>
                  <div className="font-body text-[12px] text-[#98AE95]">Overleaf compatible</div>
                </div>
                <div>
                  <div className="font-display text-title-lg font-bold text-white">AI Fix</div>
                  <div className="font-body text-[12px] text-[#98AE95]">Single-line surgical</div>
                </div>
              </div>
            </div>

            {/* Clean Architectural Flow Diagram (No Box Cards) */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8 flex flex-col gap-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-col gap-1">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-400">
                      Pipeline
                    </span>
                    <span className="font-display text-title-lg font-semibold text-white">
                      Overleaf ZIP / Multi-File Project
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-400/15 text-emerald-300 font-mono text-[11px]">
                    210 × 297 mm
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 font-mono text-[12px]">
                  <div className="flex-1 rounded-xl bg-white/[0.04] px-3.5 py-3 border border-white/10">
                    <div className="text-emerald-300">resume.tex</div>
                    <div className="text-[#98AE95] text-[11px] mt-0.5">+ classes + avatar.jpg</div>
                  </div>
                  <span className="material-symbols-outlined text-emerald-400 self-center rotate-90 sm:rotate-0" aria-hidden="true">
                    double_arrow
                  </span>
                  <div className="flex-1 rounded-xl bg-emerald-500/15 px-3.5 py-3 border border-emerald-400/35">
                    <div className="text-white font-semibold">Tectonic TeX</div>
                    <div className="text-emerald-200/80 text-[11px] mt-0.5">Live log parser &amp; AI fix</div>
                  </div>
                  <span className="material-symbols-outlined text-emerald-400 self-center rotate-90 sm:rotate-0" aria-hidden="true">
                    double_arrow
                  </span>
                  <div className="flex-1 rounded-xl bg-white/[0.04] px-3.5 py-3 border border-white/10">
                    <div className="text-white font-semibold">Output</div>
                    <div className="text-[#98AE95] text-[11px] mt-0.5">PDF • DOCX • .tex</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. Open Editorial Feedback Section */}
        <section
          id="feedback"
          className="border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 py-16 sm:py-24"
        >
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-5 flex flex-col gap-3">
              <span className="font-label text-label-sm uppercase tracking-[0.18em] text-light-primary dark:text-dark-primary">
                Share Feedback
              </span>
              <h2 className="font-display text-[30px] sm:text-[38px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface leading-tight">
                Help shape Froggie Studio.
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                Got a suggestion for templates, LaTeX editing, ATS scoring, or the AI interviewer? Drop a quick note below — we read every response.
              </p>

              <div className="pt-3 flex items-center gap-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span className="material-symbols-outlined text-[18px] text-emerald-500" aria-hidden="true">
                  bolt
                </span>
                <span>Direct creator inbox • No account needed</span>
              </div>
            </div>

            <div className="lg:col-span-7">
              {feedbackSubmitted ? (
                <div className="py-6 border-t border-b border-emerald-500/35 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                        check_circle
                      </span>
                    </span>
                    <div>
                      <div className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                        Thank you for helping Froggie leap higher!
                      </div>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Your feedback has been received cleanly.
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setFeedbackSubmitted(false)}
                    className="rounded-full"
                  >
                    Send another note
                  </Button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleFeedbackSubmit(e)} className="flex flex-col gap-5">
                  {/* Star Rating + Category Pills */}
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                    <div className="flex items-center gap-1.5" role="group" aria-label="Experience rating">
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mr-2">
                        Rating:
                      </span>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setFeedbackRating(star)}
                          aria-label={`Rate ${star} out of 5 stars`}
                          aria-pressed={feedbackRating >= star}
                          className="p-0.5 focus-visible:outline-none hover:scale-110 transition-transform"
                        >
                          <span
                            className={cn(
                              'material-symbols-outlined text-[22px]',
                              feedbackRating >= star
                                ? 'text-amber-500'
                                : 'text-light-outline-variant dark:text-dark-outline-variant',
                            )}
                            style={
                              feedbackRating >= star
                                ? { fontVariationSettings: "'FILL' 1, 'wght' 500" }
                                : undefined
                            }
                            aria-hidden="true"
                          >
                            star
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {FEEDBACK_CATEGORIES.map((cat) => {
                        const active = feedbackCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => setFeedbackCategory(cat.id)}
                            className={cn(
                              'px-3 py-1 rounded-full font-label text-[11px] border transition-colors',
                              active
                                ? 'border-light-primary dark:border-dark-primary bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary font-semibold'
                                : 'border-light-outline-variant/75 dark:border-dark-outline-variant/75 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline',
                            )}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      aria-label="Your name (optional)"
                      placeholder="Your name (optional)"
                      maxLength={120}
                      value={feedbackName}
                      onChange={(e) => setFeedbackName(e.target.value)}
                      className="w-full rounded-xl border border-light-outline-variant/85 dark:border-dark-outline-variant/85 bg-transparent px-3.5 py-2.5 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/65 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                    />
                    <input
                      type="email"
                      aria-label="Email for reply (optional)"
                      placeholder="Email for reply (optional)"
                      maxLength={160}
                      value={feedbackEmail}
                      onChange={(e) => setFeedbackEmail(e.target.value)}
                      className="w-full rounded-xl border border-light-outline-variant/85 dark:border-dark-outline-variant/85 bg-transparent px-3.5 py-2.5 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/65 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                    />
                  </div>

                  <textarea
                    rows={3}
                    required
                    minLength={3}
                    maxLength={1000}
                    aria-label="Your feedback message"
                    placeholder="Tell us what you loved, what broke, or what feature Froggie should build next..."
                    value={feedbackMessage}
                    onChange={(e) => {
                      setFeedbackMessage(e.target.value);
                      setFeedbackError(null);
                    }}
                    className="w-full rounded-xl border border-light-outline-variant/85 dark:border-dark-outline-variant/85 bg-transparent px-3.5 py-2.5 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/65 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none resize-y"
                  />

                  {feedbackError ? (
                    <p
                      role="alert"
                      className="font-body text-body-sm text-light-error dark:text-dark-error"
                    >
                      {feedbackError}
                    </p>
                  ) : null}

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      variant="primary"
                      iconRight="send"
                      disabled={isSubmittingFeedback || feedbackMessage.trim().length < 3}
                      className="rounded-full px-6 py-2.5"
                    >
                      {isSubmittingFeedback ? 'Sending...' : 'Send Feedback'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* 7. Finale CTA */}
        <section className="relative py-16 sm:py-24 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.12),transparent_70%)]"
          />

          <div className="relative max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
            <div className="md:col-span-7 flex flex-col items-center md:items-start text-center md:text-left gap-5">
              <h2 className="font-display text-[32px] sm:text-[44px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface leading-[1.08] max-w-xl">
                Ready to make your next career leap?
              </h2>

              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-lg leading-relaxed">
                Jump straight into the LaTeX Studio as a guest or sign in free to save tailored resumes, run ATS checks, and track every interview round.
              </p>

              <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-2">
                <Link
                  to="/resume"
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg font-semibold shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all"
                >
                  <span>Open Studio Free</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>

                <Link
                  to={isAuthenticated ? '/dashboard' : '/signup'}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary font-label text-label-lg transition-colors"
                >
                  <span>{isAuthenticated ? 'Go to Dashboard' : 'Create Free Account'}</span>
                </Link>
              </div>
            </div>

            <div className="md:col-span-5 relative flex flex-col items-center justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute w-64 h-64 rounded-full bg-[radial-gradient(circle,rgba(249,115,22,0.16),rgba(16,185,129,0.12)_55%,transparent_75%)] blur-2xl"
              />
              <img
                src="/cta-frog.png"
                alt="Chill Froggie ready for your next career leap"
                width={617}
                height={1080}
                className="relative w-44 sm:w-52 lg:w-56 h-auto object-contain drop-shadow-[0_24px_32px_rgba(23,29,22,0.20)] select-none"
              />
              <div
                aria-hidden="true"
                className="w-36 sm:w-44 h-3 -mt-2 rounded-full bg-emerald-950/15 dark:bg-black/45 blur-md"
              />
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Editorial Footer */}
      <footer className="border-t border-light-outline-variant/65 dark:border-dark-outline-variant/65 py-7">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <FroggieLogo to="/" compact />
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Froggie — AI Smart Studio
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <Link to="/resume" className="hover:text-light-primary dark:hover:text-dark-primary">
              LaTeX Studio
            </Link>
            <Link to="/templates" className="hover:text-light-primary dark:hover:text-dark-primary">
              Templates
            </Link>
            <Link to="/ats" className="hover:text-light-primary dark:hover:text-dark-primary">
              ATS Checker
            </Link>
            <Link to="/interviewer" className="hover:text-light-primary dark:hover:text-dark-primary">
              AI Interviewer
            </Link>
            <Link to="/jobs" className="hover:text-light-primary dark:hover:text-dark-primary">
              Job Tracker
            </Link>
            <Link
              to={isAuthenticated ? '/dashboard' : '/login'}
              className="hover:text-light-primary dark:hover:text-dark-primary font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              {isAuthenticated ? 'Dashboard' : 'Sign In'}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
