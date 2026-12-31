export interface RouteSeoMeta {
  title: string;
  description: string;
  keywords: string;
  robots: 'index, follow, max-image-preview:large' | 'noindex, nofollow';
  canonicalPath: string;
}

const SITE_ORIGIN = 'https://froggie.site';
const SITE_BANNER_URL = `${SITE_ORIGIN}/froggie-banner.png`;

const DEFAULT_SEO: RouteSeoMeta = {
  title: 'Froggie — AI Smart Studio | Resume Builder, ATS Checker & AI Interviewer',
  description:
    'Froggie AI Smart Studio: build ATS-friendly LaTeX resumes and cover letters with live A4 preview, check ATS scores, tailor resumes to job descriptions, and practice AI mock interviews.',
  keywords:
    'Froggie, Froggie AI Smart Studio, AI Smart Studio, Resume Builder, ATS Checker, AI Interviewer, LaTeX resume builder, cover letter builder',
  robots: 'index, follow, max-image-preview:large',
  canonicalPath: '/',
};

const ROUTE_SEO_MAP: Array<{ match: (path: string) => boolean; meta: RouteSeoMeta }> = [
  {
    match: (p) => p === '/templates' || p.startsWith('/templates/'),
    meta: {
      title: 'Templates — Froggie AI Smart Studio | Resume & Cover Letter Builder',
      description:
        'Browse 30+ clean, modern, and photo-ready A4 LaTeX resume and cover letter templates inside Froggie AI Smart Studio.',
      keywords:
        'Froggie AI Smart Studio, ATS resume templates, LaTeX resume templates, cover letter templates, resume builder',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/templates',
    },
  },
  {
    match: (p) => p === '/resume' || p.startsWith('/resume/'),
    meta: {
      title: 'Resume Builder & LaTeX Editor — Froggie AI Smart Studio',
      description:
        'Write, compile, and preview multi-file LaTeX resumes and cover letters in Froggie AI Smart Studio with AI error fixing, ATS checks, and PDF/DOCX/.tex export.',
      keywords:
        'Froggie AI Smart Studio, online LaTeX resume builder, multi-file LaTeX IDE, fix LaTeX with AI, PDF resume export',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/resume',
    },
  },
  {
    match: (p) => p === '/ats' || p.startsWith('/ats/'),
    meta: {
      title: 'ATS Checker & JD Tailoring — Froggie AI Smart Studio',
      description:
        'Analyze your resume against any Job Description inside Froggie AI Smart Studio, fix weak bullets with AI, and generate tailored cover letters.',
      keywords:
        'Froggie AI Smart Studio, ATS resume checker, job description keyword matcher, AI resume tailoring, ATS score analyzer',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/ats',
    },
  },
  {
    match: (p) => p === '/interviewer' || p.startsWith('/interviewer/'),
    meta: {
      title: 'AI Interviewer — Froggie AI Smart Studio',
      description:
        'Practice personalized technical & introduction mock interviews parsed from your resume across 11 languages in Froggie AI Smart Studio.',
      keywords:
        'Froggie AI Smart Studio, AI mock interviewer, resume-based technical interview, multilingual AI interview practice',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/interviewer',
    },
  },
  {
    match: (p) => p === '/jobs' || p.startsWith('/jobs/'),
    meta: {
      title: 'Job Tracker & Interview Scheduler — Froggie AI Smart Studio',
      description:
        'Log applied jobs in seconds, schedule interview rounds cleanly, monitor progression stages, and track your career readiness in Froggie AI Smart Studio.',
      keywords:
        'Froggie AI Smart Studio, job tracker, interview scheduler, job application Kanban board',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/jobs',
    },
  },
  {
    match: (p) => p === '/signup',
    meta: {
      title: 'Create Free Account — Froggie AI Smart Studio',
      description:
        'Create your Froggie AI Smart Studio account with email verification or Google Sign-In to build resumes, run ATS checks, and practice AI mock interviews.',
      keywords: 'Froggie AI Smart Studio signup, Froggie account, Resume Builder ATS Checker AI Interviewer',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/signup',
    },
  },
  {
    match: (p) => p === '/login',
    meta: {
      title: 'Sign In — Froggie AI Smart Studio',
      description:
        'Sign in to Froggie AI Smart Studio to access your Resume Builder, ATS Checker, Templates, and AI Mock Interviewer.',
      keywords: 'Froggie AI Smart Studio login, Froggie sign in, Google sign in',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/login',
    },
  },
  {
    match: (p) => p === '/about',
    meta: {
      title: 'About Froggie — AI Smart Studio',
      description:
        'Learn how Froggie AI Smart Studio unifies Tectonic LaTeX resume editing, ATS scoring, AI mock interviews, and job application tracking.',
      keywords: 'About Froggie AI Smart Studio, LaTeX resume platform, ATS resume tools',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/about',
    },
  },
  {
    match: (p) => p === '/privacy',
    meta: {
      title: 'Privacy Policy — Froggie AI Smart Studio',
      description:
        'Read how Froggie AI Smart Studio protects user data, manages Google AdSense cookies, and supports account deletion.',
      keywords: 'Froggie Privacy Policy, Google AdSense cookies disclosure, resume data privacy',
      robots: 'index, follow, max-image-preview:large',
      canonicalPath: '/privacy',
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
      title: 'Account & Security — Froggie AI Smart Studio',
      description: 'Froggie AI Smart Studio authentication, password reset, and account settings.',
      keywords: 'Froggie AI Smart Studio account settings',
      robots: 'noindex, nofollow',
      canonicalPath: '/login',
    },
  },
];

const NOT_FOUND_SEO: RouteSeoMeta = {
  title: '404 — Page Not Found | Froggie AI Smart Studio',
  description: 'The requested page could not be found in Froggie AI Smart Studio.',
  keywords: '404 not found, Froggie AI Smart Studio',
  robots: 'noindex, nofollow',
  canonicalPath: '/404',
};

export function resolveRouteSeo(pathname: string): RouteSeoMeta {
  const clean = pathname || '/';
  const found = ROUTE_SEO_MAP.find((entry) => entry.match(clean));
  return found ? found.meta : NOT_FOUND_SEO;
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
  upsertMetaTag('name', 'thumbnail', SITE_BANNER_URL);
  upsertMetaTag('property', 'og:site_name', 'Froggie AI Smart Studio');
  upsertMetaTag('property', 'og:title', meta.title);
  upsertMetaTag('property', 'og:description', meta.description);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:image', SITE_BANNER_URL);
  upsertMetaTag('property', 'og:image:secure_url', SITE_BANNER_URL);
  upsertMetaTag('name', 'twitter:title', meta.title);
  upsertMetaTag('name', 'twitter:description', meta.description);
  upsertMetaTag('name', 'twitter:image', SITE_BANNER_URL);
  upsertCanonical(canonicalUrl);
  return meta;
}
