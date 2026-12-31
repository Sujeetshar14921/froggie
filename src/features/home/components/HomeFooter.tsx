import { Link } from 'react-router-dom';
import { FroggieLogo } from '@/shared/ui/FroggieLogo';

interface HomeFooterProps {
  isAuthenticated: boolean;
}

const WORKSPACE_LINKS = [
  { label: 'LaTeX Studio', to: '/resume' },
  { label: 'Templates Gallery', to: '/templates' },
  { label: 'ATS Checker', to: '/ats' },
  { label: 'AI Interviewer', to: '/interviewer' },
  { label: 'Job Tracker', to: '/jobs' },
] as const;

const PLATFORM_LINKS = [
  { label: 'About Froggie', to: '/about' },
  { label: 'Privacy Policy', to: '/privacy' },
  { label: 'Share Feedback', to: '/#feedback' },
] as const;

/**
 * Editorial multi-column footer linking workspace tools, about/privacy pages, and account actions.
 */
export function HomeFooter({ isAuthenticated }: HomeFooterProps) {
  return (
    <footer className="relative overflow-hidden border-t border-light-outline-variant/65 dark:border-dark-outline-variant/65 bg-light-surface-container-low/45 dark:bg-dark-surface-container-low/25">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/4 w-96 h-48 rounded-full bg-emerald-500/10 blur-3xl"
      />

      <div className="relative max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-8 sm:pt-14 sm:pb-9">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
          {/* Brand Editorial Column */}
          <div className="lg:col-span-5 flex flex-col items-start gap-4">
            <FroggieLogo to="/" />

            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-sm leading-relaxed">
              Modular Tectonic LaTeX resumes, instant ATS audits, voice AI mock interviews, and round-by-round job tracking in one serene workspace.
            </p>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-emerald-500/25 bg-emerald-500/[0.07] dark:bg-emerald-400/[0.08]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              <span className="font-mono text-[11px] text-emerald-800 dark:text-emerald-300">
                Tectonic TeX • Print-Grade A4
              </span>
            </div>
          </div>

          {/* Open Typography Link Columns */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
            <div className="flex flex-col gap-3">
              <h2 className="font-label text-[11px] font-semibold uppercase tracking-[0.16em] text-light-on-surface dark:text-dark-on-surface">
                Workspace
              </h2>
              <ul className="flex flex-col gap-2.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {WORKSPACE_LINKS.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="hover:text-light-primary dark:hover:text-dark-primary transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-3">
              <h2 className="font-label text-[11px] font-semibold uppercase tracking-[0.16em] text-light-on-surface dark:text-dark-on-surface">
                Platform
              </h2>
              <ul className="flex flex-col gap-2.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <li>
                  <Link
                    to="/"
                    className="hover:text-light-primary dark:hover:text-dark-primary transition-colors"
                  >
                    Home
                  </Link>
                </li>
                {PLATFORM_LINKS.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className="hover:text-light-primary dark:hover:text-dark-primary transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1 flex flex-col gap-3">
              <h2 className="font-label text-[11px] font-semibold uppercase tracking-[0.16em] text-light-on-surface dark:text-dark-on-surface">
                Account
              </h2>
              <ul className="flex flex-col gap-2.5 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {isAuthenticated ? (
                  <>
                    <li>
                      <Link
                        to="/dashboard"
                        className="hover:text-light-primary dark:hover:text-dark-primary transition-colors"
                      >
                        Dashboard
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/settings"
                        className="hover:text-light-primary dark:hover:text-dark-primary transition-colors"
                      >
                        Account Settings
                      </Link>
                    </li>
                  </>
                ) : (
                  <>
                    <li>
                      <Link
                        to="/login"
                        className="hover:text-light-primary dark:hover:text-dark-primary transition-colors"
                      >
                        Sign In
                      </Link>
                    </li>
                    <li>
                      <Link
                        to="/signup"
                        className="hover:text-light-primary dark:hover:text-dark-primary transition-colors"
                      >
                        Create Free Account
                      </Link>
                    </li>
                  </>
                )}
              </ul>

              <div className="pt-1">
                <Link
                  to="/resume"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary font-label text-label-sm font-semibold text-light-on-surface dark:text-dark-on-surface transition-colors"
                >
                  <span>Open Studio</span>
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Hairline Legal & Brand Strip */}
        <div className="mt-10 pt-5 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50 flex flex-wrap items-center justify-between gap-4 font-body text-[12px] text-light-on-surface-variant/85 dark:text-dark-on-surface-variant/85">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>© {new Date().getFullYear()} Froggie AI Smart Studio</span>
            <span aria-hidden="true" className="opacity-40">
              •
            </span>
            <span className="font-mono text-[11px] opacity-80">froggie.site</span>
          </div>

          <nav aria-label="Footer legal links" className="flex flex-wrap items-center gap-5">
            <Link to="/about" className="hover:text-light-primary dark:hover:text-dark-primary transition-colors">
              About
            </Link>
            <Link to="/privacy" className="hover:text-light-primary dark:hover:text-dark-primary transition-colors">
              Privacy Policy
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
