import { Link } from 'react-router-dom';

interface HomeHeroSectionProps {
  isAuthenticated: boolean;
}

/**
 * Asymmetric editorial hero banner with action CTAs, hairline metric strip, and 3D folder artwork.
 */
export function HomeHeroSection({ isAuthenticated }: HomeHeroSectionProps) {
  return (
    <section className="relative pt-8 pb-12 sm:pt-14 sm:pb-24 lg:pt-20 lg:pb-28 overflow-hidden">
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
            <div className="pr-2 sm:pr-4">
              <div className="font-display text-title-lg sm:text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
                Tectonic
              </div>
              <div className="font-body text-[11px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Real Tex Engine
              </div>
            </div>
            <div className="px-2 sm:px-4">
              <div className="font-display text-title-lg sm:text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
                90 +
              </div>
              <div className="font-body text-[11px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Curated Layouts
              </div>
            </div>
            <div className="pl-2 sm:pl-4">
              <div className="font-display text-title-lg sm:text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
                11
              </div>
              <div className="font-body text-[11px] sm:text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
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
  );
}
