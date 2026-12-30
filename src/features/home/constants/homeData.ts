export const HOME_FEATURES = [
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

export const MARQUEE_ITEMS = [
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
] as const;

export const WORKFLOW_STEPS = [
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
] as const;

export const FEEDBACK_CATEGORIES = [
  { id: 'general', label: 'General' },
  { id: 'latex', label: 'LaTeX Studio' },
  { id: 'ats', label: 'ATS Checker' },
  { id: 'interviewer', label: 'AI Interviewer' },
  { id: 'feature', label: 'Feature Idea' },
  { id: 'bug', label: 'Bug Report' },
] as const;
