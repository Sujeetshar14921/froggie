import { useRef } from 'react';
import type { AuthUser } from '@/features/auth/types';
import { Button } from '@/shared/ui/Button';
import { UserAvatar } from '@/shared/ui/UserAvatar';

interface DashboardHeaderProps {
  user: AuthUser | null;
  totalResumes: number;
  isCreating: boolean;
  isImportingZip: boolean;
  onCreateNew: () => void;
  onImportZip: (file: File) => void;
}

/**
 * Top workspace header showing user greeting, resume count badge, ZIP import, and New Resume CTA.
 */
export function DashboardHeader({
  user,
  totalResumes,
  isCreating,
  isImportingZip,
  onCreateNew,
  onImportZip,
}: DashboardHeaderProps) {
  const headerZipRef = useRef<HTMLInputElement>(null);

  return (
    <header className="flex flex-wrap items-center justify-between gap-gutter-md">
      <div>
        <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
          <h1 className="font-headline text-headline-md lg:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
            Dashboard
          </h1>
          <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm tabular-nums">
            {totalResumes}
          </span>
        </div>
        <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-2 mt-0.5">
          {user ? <UserAvatar user={user} size="xs" /> : null}
          <span>
            Welcome back, {user?.name ?? 'there'} — manage your LaTeX documents, track job rounds, and monitor readiness.
          </span>
        </div>
      </div>

      <div className="w-full sm:w-auto flex flex-wrap items-center gap-2">
        <input
          ref={headerZipRef}
          type="file"
          accept=".zip,application/zip,application/x-zip-compressed"
          className="sr-only"
          aria-label="Import LaTeX .zip archive"
          onChange={(e) => {
            const selected = e.target.files?.[0];
            e.target.value = '';
            if (selected) onImportZip(selected);
          }}
        />
        <Button
          variant="outline"
          size="sm"
          icon="folder_zip"
          disabled={isImportingZip}
          onClick={() => headerZipRef.current?.click()}
          title="Import a LaTeX .zip archive (prefers main.tex or auto-detects entry .tex)"
        >
          {isImportingZip ? 'Importing .zip...' : 'Import .zip'}
        </Button>
        <Button
          variant="primary"
          size="sm"
          icon="add"
          disabled={isCreating}
          onClick={onCreateNew}
        >
          {isCreating ? 'Creating...' : 'New Document'}
        </Button>
      </div>
    </header>
  );
}
