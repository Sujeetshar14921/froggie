import { lazy, Suspense, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { apiFetchJson } from '@/shared/api/apiClient';
import { useAppDispatch, useAppSelector } from '@/app/store';
import { setAuthenticatedUser } from '@/features/auth/store/authSlice';
import type { AuthUser } from '@/features/auth/types';
import { cn } from '@/shared/utils/cn';
import { applyRouteSeo } from '@/shared/utils/seo';
import { ToastBanner } from '@/shared/ui/ToastBanner';

const LazyGmailLoginModal = lazy(() =>
  import('@/features/auth/components/GmailLoginModal').then((m) => ({ default: m.GmailLoginModal })),
);

const LazyFroggieCopilotWidget = lazy(() =>
  import('@/features/copilot/components/FroggieCopilotWidget').then((m) => ({
    default: m.FroggieCopilotWidget,
  })),
);

export function AppLayout() {
  const dispatch = useAppDispatch();
  const theme = useAppSelector((state) => state.editorUi.theme);
  const { gmailModalOpen, isAuthenticated, user } = useAppSelector((state) => state.auth);
  const { pathname } = useLocation();
  const isLockedWorkspace = pathname === '/resume' || pathname.startsWith('/resume/');
  const verifiedSessionForUserRef = useRef<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    applyRouteSeo(pathname);
  }, [pathname]);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      verifiedSessionForUserRef.current = null;
      return;
    }
    if (verifiedSessionForUserRef.current === user.id) {
      return;
    }
    verifiedSessionForUserRef.current = user.id;
    let cancelled = false;
    void apiFetchJson<{ user: AuthUser }>('/api/auth/me')
      .then((res) => {
        if (!cancelled && res?.user) {
          dispatch(setAuthenticatedUser(res.user));
        }
      })
      .catch(() => {
        // 401 errors trigger automatic sign-out via apiClient; ignore transient offline errors
      });
    return () => {
      cancelled = true;
    };
  }, [dispatch, isAuthenticated, user]);

  return (
    <div
      className={cn(
        isLockedWorkspace ? 'h-dvh overflow-hidden' : 'min-h-screen',
        'flex flex-col bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface',
      )}
    >
      <div className={cn('flex-1 flex flex-col min-h-0', isLockedWorkspace && 'overflow-hidden')}>
        <Outlet />
      </div>
      {gmailModalOpen ? (
        <Suspense fallback={null}>
          <LazyGmailLoginModal />
        </Suspense>
      ) : null}
      {isAuthenticated && user ? (
        <Suspense fallback={null}>
          <LazyFroggieCopilotWidget />
        </Suspense>
      ) : null}
      <ToastBanner />
    </div>
  );
}
