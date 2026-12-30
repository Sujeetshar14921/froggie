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
        'flex items-center gap-2.5 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded',
        className,
      )}
      title="Froggie — AI Smart Studio"
      aria-label="Froggie AI Smart Studio Home"
    >
      <img
        src="/froggie-logo.png?v=2"
        alt="Froggie logo"
        width={compact ? 38 : 44}
        height={compact ? 38 : 44}
        className={cn(
          'object-contain shrink-0 transition-transform duration-150 group-hover:scale-105 select-none',
          compact ? 'w-9 h-9 sm:w-10 sm:h-10' : 'w-11 h-11',
        )}
      />
      {!compact && (
        <span
          className={cn(
            'font-title text-[19px] font-bold tracking-tight',
            inverted
              ? 'text-white'
              : 'text-light-on-surface dark:text-dark-on-surface',
          )}
        >
          froggie.
        </span>
      )}
    </Link>
  );
}
