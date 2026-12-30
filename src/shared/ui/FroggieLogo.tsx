import { Link } from 'react-router-dom';
import { cn } from '@/shared/utils/cn';

interface FroggieLogoProps {
  compact?: boolean;
  inverted?: boolean;
  to?: string;
  className?: string;
}

export function FroggieLogo({
  compact = false,
  inverted = false,
  to = '/dashboard',
  className,
}: FroggieLogoProps) {
  return (
    <Link
      to={to}
      className={cn(
        'flex items-center gap-3 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded',
        className,
      )}
      title="Froggie — AI Smart Studio"
      aria-label="Froggie AI Smart Studio Home"
    >
      <img
        src="/froggie-logo.svg"
        alt="Froggie logo"
        width={compact ? 32 : 38}
        height={compact ? 32 : 38}
        className={cn(
          'object-contain shrink-0 transition-transform duration-150 group-hover:scale-105',
          compact ? 'w-8 h-8' : 'w-9 h-9',
        )}
      />
      {!compact && (
        <div className="flex flex-col leading-none">
          <span
            className={cn(
              'font-title text-title-lg font-bold tracking-tight',
              inverted
                ? 'text-white'
                : 'text-light-on-surface dark:text-dark-on-surface',
            )}
          >
            froggie.
          </span>
          <span
            className={cn(
              'font-label text-[9px] font-semibold uppercase tracking-wider mt-0.5',
              inverted
                ? 'text-dark-primary'
                : 'text-light-primary dark:text-dark-primary',
            )}
          >
            AI Smart Studio
          </span>
        </div>
      )}
    </Link>
  );
}
