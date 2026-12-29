import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, RouterProvider, useLocation } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { MinimalSpinnerFallback } from '../components/common/LoadingOverlay';
import { AppLayout } from '../components/layout/AppLayout';
import { NotFoundPage } from '../pages/NotFoundPage';
import { readStoredAuthBundle } from '../services/apiClient';
import { useAppSelector } from '../store';

const LazyHomePage = lazy(() =>
  import('../pages/HomePage').then((m) => ({ default: m.HomePage })),
);

const LazyDashboardPage = lazy(() =>
  import('../pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);

const LazyTemplatesPage = lazy(() =>
  import('../pages/TemplatesPage').then((m) => ({ default: m.TemplatesPage })),
);

const LazyResumeEditorPage = lazy(() =>
  import('../pages/ResumeEditorPage').then((m) => ({ default: m.ResumeEditorPage })),
);

const LazyAtsCheckerPage = lazy(() =>
  import('../pages/AtsCheckerPage').then((m) => ({ default: m.AtsCheckerPage })),
);

const LazySettingsPage = lazy(() =>
  import('../pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

const LazyAiInterviewerPage = lazy(() =>
  import('../pages/AiInterviewerPage').then((m) => ({ default: m.AiInterviewerPage })),
);

const LazyJobsPage = lazy(() =>
  import('../pages/JobsPage').then((m) => ({ default: m.JobsPage })),
);

const LazyLoginPage = lazy(() =>
  import('../pages/LoginPage').then((m) => ({ default: m.LoginPage })),
);

const LazySignupPage = lazy(() =>
  import('../pages/SignupPage').then((m) => ({ default: m.SignupPage })),
);

const LazyForgotPasswordPage = lazy(() =>
  import('../pages/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);

const LazyAuthCallbackPage = lazy(() =>
  import('../pages/AuthCallbackPage').then((m) => ({ default: m.AuthCallbackPage })),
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
        path: '*',
        element: <NotFoundPage />,
      },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
