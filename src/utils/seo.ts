export interface RouteSeoMeta {
  title: string;
  description: string;
  keywords: string;
  robots: 'index, follow, max-image-preview:large' | 'noindex, nofollow';
  canonicalPath: string;
}

const SITE_ORIGIN = 'https://froggie.site';

const DEFAULT_SEO: RouteSeoMeta = {
  title: 'Froggie — AI LaTeX Resume Studio, ATS Checker & AI Interviewer',
  description:
    'Build ATS-friendly LaTeX resumes and cover letters in minutes with Froggie. Live LaTeX studio, 30+ templates, AI ATS score checker, JD resume tailoring, and multilingual AI mock interviews.',
  keywords:
    'AI LaTeX resume builder, LaTeX resume studio, ATS resume checker, cover letter generator, AI mock interviewer, Froggie',
  robots: 'index, follow, max-image-preview:large',
  canonicalPath: '/',
};

const ROUTE_SEO_MAP: Array<{ match: (path: string) => boolean; meta: RouteSeoMeta }> = [
  {
    match: (p) => p === '/templates' || p.startsWith('/templates/'),
    meta: {
      title: 'ATS LaTeX Resume & Cover Letter Templates — Froggie',
      description:
        'Browse 30+ clean, modern, and photo-ready A4 LaTeX resume and cover letter templates. Instant live preview and customizable source code in Froggie Studio.',
      keywords:
        'ATS resume templates, LaTeX resume templates, cover letter LaTeX templates, software engineer resume template, Froggie templates',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/templates',
    },
  },
  {
    match: (p) => p === '/resume' || p.startsWith('/resume/'),
    meta: {
      title: 'Online LaTeX Resume & Cover Letter IDE — Froggie Studio',
      description:
        'Write, compile, and preview modular multi-file LaTeX resumes and cover letters with instant AI error fixing, universal ATS compliance scoring, and PDF/DOCX/.tex export.',
      keywords:
        'online LaTeX resume editor, modular LaTeX resume IDE, fix LaTeX with AI, LaTeX PDF export, Froggie studio',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/resume',
    },
  },
  {
    match: (p) => p === '/ats' || p.startsWith('/ats/'),
    meta: {
      title: 'AI ATS Resume Checker & JD Tailoring Studio — Froggie',
      description:
        'Analyze your resume against any Job Description, uncover missing keywords and weak bullets, tailor your LaTeX resume with AI, and generate matching cover letters.',
      keywords:
        'ATS resume checker, job description keyword matcher, AI resume tailoring, AI cover letter generator, ATS optimization',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/ats',
    },
  },
  {
    match: (p) => p === '/interviewer' || p.startsWith('/interviewer/'),
    meta: {
      title: 'AI Mock Interviewer (Voice, Proctored & Multi-Language) — Froggie',
      description:
        'Practice personalized technical & introduction interviews parsed directly from your resume across 11 languages with live voice AI and anti-cheat webcam proctoring.',
      keywords:
        'AI mock interviewer, resume based technical interview, multilingual AI interview practice, proctored AI interview, Froggie',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/interviewer',
    },
  },
  {
    match: (p) => p === '/signup',
    meta: {
      title: 'Create Free Account — Froggie AI LaTeX Resume Studio',
      description:
        'Sign up for Froggie with verified Gmail/email or direct Google Sign-In to save modular LaTeX resumes, check ATS readiness, and practice AI mock interviews.',
      keywords: 'Froggie signup, create LaTeX resume account, AI resume builder account',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/signup',
    },
  },
  {
    match: (p) => p === '/login',
    meta: {
      title: 'Log In — Froggie AI LaTeX Resume Studio',
      description:
        'Log in to Froggie using your verified email & password or direct Google Sign-In to access your LaTeX resumes, templates, ATS reports, and interview history.',
      keywords: 'Froggie login, Google resume workspace login',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/login',
    },
  },
  {
    match: (p) => p === '/dashboard' || p === '/',
    meta: DEFAULT_SEO,
  },
  {
    match: (p) =>
      p === '/auth/callback' || p === '/forgot-password' || p === '/settings',
    meta: {
      title: 'Account & Verification — Froggie',
      description: 'Froggie authentication, security verification, and workspace settings.',
      keywords: 'Froggie account settings',
      robots: 'noindex, nofollow',
      canonicalPath: '/login',
    },
  },
];

export function resolveRouteSeo(pathname: string): RouteSeoMeta {
  const clean = pathname || '/';
  const found = ROUTE_SEO_MAP.find((entry) => entry.match(clean));
  return found ? found.meta : DEFAULT_SEO;
}

function upsertMetaTag(attrName: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(url: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

export function applyRouteSeo(pathname: string): RouteSeoMeta {
  const meta = resolveRouteSeo(pathname);
  if (typeof document === 'undefined') return meta;

  const canonicalUrl = `${SITE_ORIGIN}${meta.canonicalPath}`;
  document.title = meta.title;
  upsertMetaTag('name', 'description', meta.description);
  upsertMetaTag('name', 'keywords', meta.keywords);
  upsertMetaTag('name', 'robots', meta.robots);
  upsertMetaTag('property', 'og:title', meta.title);
  upsertMetaTag('property', 'og:description', meta.description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('name', 'twitter:title', meta.title);
  upsertMetaTag('name', 'twitter:description', meta.description);
  upsertCanonical(canonicalUrl);
  return meta;
}
