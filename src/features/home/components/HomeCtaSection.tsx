import { Link } from 'react-router-dom';

interface HomeCtaSectionProps {
  isAuthenticated: boolean;
}

/**
 * Finale conversion banner pairing primary studio actions with the chill Froggie mascot illustration.
 */
export function HomeCtaSection({ isAuthenticated }: HomeCtaSectionProps) {
  return (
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
            Sign in free to craft tailored LaTeX resumes, run ATS audits, practice voice AI mock interviews, and track every hiring round in one place.
          </p>

          <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-2">
            <Link
              to="/resume"
              className="inline-flex items-center gap-2 px-7 py-3 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-lg font-semibold shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all"
            >
              <span>{isAuthenticated ? 'Open Studio' : 'Start Free with Account'}</span>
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
  );
}
