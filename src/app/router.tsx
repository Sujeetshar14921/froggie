import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, RouterProvider, useLocation, useRouteError } from 'react-router-dom';
import { readStoredAuthBundle } from '@/shared/api/apiClient';
import { AppLayout } from '@/shared/layout/AppLayout';
import { Button } from '@/shared/ui/Button';
import { MinimalSpinnerFallback } from '@/shared/ui/LoadingOverlay';
import { NotFoundPage } from './NotFoundPage';
import { useAppSelector } from './store';

const CHUNK_RELOAD_KEY = 'froggie:chunk-reload-attempted';

function lazyWithRetry<T extends ComponentType<unknown>>(
  factory: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      const mod = await factory();
      try {
        sessionStorage.removeItem(CHUNK_RELOAD_KEY);
      } catch {
        // Ignore storage error
      }
      return mod;
    } catch (err) {
      let alreadyAttempted = false;
      try {
        alreadyAttempted = sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1';
      } catch {
        alreadyAttempted = true;
      }
      if (!alreadyAttempted && typeof window !== 'undefined') {
        try {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
        } catch {
          // Ignore storage error
        }
        window.location.reload();
        return new Promise<never>(() => { });
      }
      throw err;
    }
  });
}

const LazyHomePage = lazyWithRetry(() =>
  import('@/features/home/pages/HomePage').then((m) => ({ default: m.HomePage })),
);

const LazyDashboardPage = lazyWithRetry(() =>
  import('@/features/dashboard/pages/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  })),
);

const LazyTemplatesPage = lazyWithRetry(() =>
  import('@/features/templates/pages/TemplatesPage').then((m) => ({
    default: m.TemplatesPage,
  })),
);

const LazyResumeEditorPage = lazyWithRetry(() =>
  import('@/features/studio/pages/ResumeEditorPage').then((m) => ({
    default: m.ResumeEditorPage,
  })),
);

const LazyAtsCheckerPage = lazyWithRetry(() =>
  import('@/features/ats/pages/AtsCheckerPage').then((m) => ({ default: m.AtsCheckerPage })),
);

const LazySettingsPage = lazyWithRetry(() =>
  import('@/features/settings/pages/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  })),
);

const LazyAiInterviewerPage = lazyWithRetry(() =>
  import('@/features/interviewer/pages/AiInterviewerPage').then((m) => ({
    default: m.AiInterviewerPage,
  })),
);

const LazyJobsPage = lazyWithRetry(() =>
  import('@/features/jobs/pages/JobsPage').then((m) => ({ default: m.JobsPage })),
);

const LazyLoginPage = lazyWithRetry(() =>
  import('@/features/auth/pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);

const LazySignupPage = lazyWithRetry(() =>
  import('@/features/auth/pages/SignupPage').then((m) => ({ default: m.SignupPage })),
);

const LazyForgotPasswordPage = lazyWithRetry(() =>
  import('@/features/auth/pages/ForgotPasswordPage').then((m) => ({
    default: m.ForgotPasswordPage,
  })),
);

const LazyAuthCallbackPage = lazyWithRetry(() =>
  import('@/features/auth/pages/AuthCallbackPage').then((m) => ({
    default: m.AuthCallbackPage,
  })),
);

const LazyAboutPage = lazyWithRetry(() =>
  import('@/features/legal/pages/AboutPage').then((m) => ({ default: m.AboutPage })),
);

const LazyPrivacyPolicyPage = lazyWithRetry(() =>
  import('@/features/legal/pages/PrivacyPolicyPage').then((m) => ({
    default: m.PrivacyPolicyPage,
  })),
);

function RequireAuth({ children }: { children: ReactNode }) {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const user = useAppSelector((state) => state.auth.user);
  const location = useLocation();
  const hasSessionToken = Boolean(readStoredAuthBundle()?.session.accessToken);

  if (!isAuthenticated || !user || !hasSessionToken) {
    const redirect = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?redirect=${redirect}`} replace />;
  }

  return <>{children}</>;
}

function RouteErrorFallback() {
  const routeError = useRouteError();
  const detail =
    routeError instanceof Error
      ? routeError.message
      : typeof routeError === 'string'
        ? routeError
        : '';

  return (
    <div className="flex-1 flex items-center justify-center p-gutter-xl bg-light-surface dark:bg-dark-surface">
      <div className="max-w-md w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
        <span
          className="material-symbols-outlined text-display-lg text-light-error dark:text-dark-error"
          aria-hidden="true"
        >
          warning
        </span>
        <h2 className="font-display text-headline-md font-semibold text-light-on-surface dark:text-dark-on-surface">
          Failed to Load View
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          A route chunk failed to load or threw an unexpected error. Refresh to retry.
        </p>
        {detail ? (
          <p className="w-full px-3 py-1.5 rounded bg-light-surface-container dark:bg-dark-surface-container-high font-mono text-[11px] text-light-error dark:text-dark-error break-words">
            {detail}
          </p>
        ) : null}
        <Button variant="primary" icon="refresh" onClick={() => window.location.reload()}>
          Reload Page
        </Button>
      </div>
    </div>
  );
}

function withSuspense(node: ReactNode) {
  return <Suspense fallback={<MinimalSpinnerFallback />}>{node}</Suspense>;
}

function RootRedirect() {
  const hashStr = window.location.hash;
  const searchStr = window.location.search;
  const searchParams = new URLSearchParams(searchStr);
  const hasAuthHash =
    hashStr.includes('access_token=') ||
    hashStr.includes('error=') ||
    hashStr.includes('error_description=');
  const hasAuthQuery = Boolean(
    searchParams.get('code') ||
    searchParams.get('token_hash') ||
    searchParams.get('error') ||
    searchParams.get('error_description'),
  );

  if (hasAuthHash || hasAuthQuery) {
    return <Navigate to={`/auth/callback${searchStr}${hashStr}`} replace />;
  }

  return withSuspense(<LazyHomePage />);
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <RouteErrorFallback />,
    children: [
      {
        index: true,
        element: <RootRedirect />,
      },
      {
        path: 'dashboard',
        element: withSuspense(
          <RequireAuth>
            <LazyDashboardPage />
          </RequireAuth>,
        ),
      },
      {
        path: 'settings',
        element: withSuspense(
          <RequireAuth>
            <LazySettingsPage />
          </RequireAuth>,
        ),
      },
      {
        path: 'interviewer',
        element: withSuspense(
          <RequireAuth>
            <LazyAiInterviewerPage />
          </RequireAuth>,
        ),
      },
      {
        path: 'jobs',
        element: withSuspense(
          <RequireAuth>
            <LazyJobsPage />
          </RequireAuth>,
        ),
      },
      {
        path: 'ats',
        element: withSuspense(
          <RequireAuth>
            <LazyAtsCheckerPage />
          </RequireAuth>,
        ),
      },
      {
        path: 'resume',
        element: withSuspense(
          <RequireAuth>
            <LazyResumeEditorPage />
          </RequireAuth>,
        ),
      },
      {
        path: 'resume/:id',
        element: withSuspense(
          <RequireAuth>
            <LazyResumeEditorPage />
          </RequireAuth>,
        ),
      },
      {
        path: 'templates',
        element: withSuspense(
          <RequireAuth>
            <LazyTemplatesPage />
          </RequireAuth>,
        ),
      },
      {
        path: 'login',
        element: withSuspense(<LazyLoginPage />),
      },
      {
        path: 'signup',
        element: withSuspense(<LazySignupPage />),
      },
      {
        path: 'forgot-password',
        element: withSuspense(<LazyForgotPasswordPage />),
      },
      {
        path: 'auth/callback',
        element: withSuspense(<LazyAuthCallbackPage />),
      },
      {
        path: 'about',
        element: withSuspense(<LazyAboutPage />),
      },
      {
        path: 'privacy',
        element: withSuspense(<LazyPrivacyPolicyPage />),
      },
      {
        path: '*',
        element: <NotFoundPage />,
      },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
