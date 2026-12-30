import { Link } from 'react-router-dom';
import { FroggieLogo } from '@/shared/ui/FroggieLogo';

interface HomeFooterProps {
  isAuthenticated: boolean;
}

/**
 * Minimal editorial footer linking core workspace tools and account entry.
 */
export function HomeFooter({ isAuthenticated }: HomeFooterProps) {
  return (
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
  );
}
