import { useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '@/features/auth/types';
import { cn } from '@/shared/utils/cn';

interface UserAvatarProps {
  user: Pick<AuthUser, 'name' | 'email' | 'avatarUrl'>;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-7 h-7 text-label-sm',
  md: 'w-9 h-9 text-label-md',
  lg: 'w-11 h-11 text-title-md',
};

const gravatarHashCache = new Map<string, string>();

async function computeSha256Hex(input: string): Promise<string | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
  try {
    const bytes = new TextEncoder().encode(input);
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return null;
  }
}

/**
 * Displays the user's logged-in email profile photo (Google OAuth / profile URL, then Gravatar `?d=404`),
 * falling back cleanly to crisp initials when no email logo exists.
 */
export function UserAvatar({ user, size = 'sm', className }: UserAvatarProps) {
  const normalizedEmail = (user.email ?? '').trim().toLowerCase();
  const [gravatarUrl, setGravatarUrl] = useState<string | null>(() => {
    const cached = normalizedEmail ? gravatarHashCache.get(normalizedEmail) : undefined;
    return cached ? `https://www.gravatar.com/avatar/${cached}?s=160&d=404` : null;
  });
  const [candidateIdx, setCandidateIdx] = useState(0);

  useEffect(() => {
    setCandidateIdx(0);
    if (!normalizedEmail) {
      setGravatarUrl(null);
      return;
    }
    const cached = gravatarHashCache.get(normalizedEmail);
    if (cached) {
      setGravatarUrl(`https://www.gravatar.com/avatar/${cached}?s=160&d=404`);
      return;
    }
    let cancelled = false;
    void computeSha256Hex(normalizedEmail).then((hash) => {
      if (cancelled || !hash) return;
      gravatarHashCache.set(normalizedEmail, hash);
      setGravatarUrl(`https://www.gravatar.com/avatar/${hash}?s=160&d=404`);
    });
    return () => {
      cancelled = true;
    };
  }, [normalizedEmail, user.avatarUrl]);

  const candidates = useMemo(() => {
    const list: string[] = [];
    if (user.avatarUrl?.trim()) list.push(user.avatarUrl.trim());
    if (gravatarUrl && gravatarUrl !== user.avatarUrl?.trim()) list.push(gravatarUrl);
    return list;
  }, [user.avatarUrl, gravatarUrl]);

  const activeSrc = candidateIdx < candidates.length ? candidates[candidateIdx] : null;
  const initial =
    (user.name?.trim() || user.email?.trim() || 'F').slice(0, 1).toUpperCase();

  return (
    <div
      className={cn(
        'rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label font-semibold flex items-center justify-center shrink-0 overflow-hidden ring-1 ring-light-outline-variant/60 dark:ring-dark-outline-variant/60',
        SIZE_CLASSES[size],
        className,
      )}
    >
      {activeSrc ? (
        <img
          src={activeSrc}
          alt={user.name || user.email}
          referrerPolicy="no-referrer"
          onError={() => setCandidateIdx((prev) => prev + 1)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}
