import { lazy, Suspense, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAppSelector } from '../../store';
import { cn } from '../../utils/cn';
import { applyRouteSeo } from '../../utils/seo';
import { ToastBanner } from '../common/ToastBanner';

const LazyGmailLoginModal = lazy(() =>
  import('../auth/GmailLoginModal').then((m) => ({ default: m.GmailLoginModal })),
);

export function AppLayout() {
  const theme = useAppSelector((state) => state.editorUi.theme);
  const gmailModalOpen = useAppSelector((state) => state.auth.gmailModalOpen);
  const { pathname } = useLocation();
  const isLockedWorkspace = pathname === '/resume' || pathname.startsWith('/resume/');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    applyRouteSeo(pathname);
  }, [pathname]);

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
      <ToastBanner />
    </div>
  );
}
