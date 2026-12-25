import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from './Button';

interface ErrorBoundaryProps {
  children: ReactNode;
  title?: string;
  description?: string;
  variant?: 'page' | 'pane';
  resetKeys?: unknown[];
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

function areArraysEqual(a: unknown[] = [], b: unknown[] = []): boolean {
  if (a.length !== b.length) return false;
  return a.every((val, idx) => Object.is(val, b[idx]));
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ErrorBoundary caught an error:', error, info.componentStack);
  }

  public componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      !areArraysEqual(prevProps.resetKeys, this.props.resetKeys)
    ) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onReset?.();
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isPage = this.props.variant === 'page';

    return (
      <div
        role="alert"
        className={
          isPage
            ? 'min-h-screen flex items-center justify-center bg-light-surface dark:bg-dark-surface p-gutter-xl'
            : 'flex-1 flex items-center justify-center p-gutter-xl bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-lg border border-light-error/40 dark:border-dark-error/40 m-gutter-md'
        }
      >
        <div className="max-w-md w-full rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container p-gutter-xl shadow-lg flex flex-col items-center text-center gap-gutter-md">
          <div className="w-12 h-12 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container flex items-center justify-center">
            <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
              error
            </span>
          </div>
          <div>
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              {this.props.title ?? 'Something went wrong'}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-gutter-xs">
              {this.props.description ??
                'This section hit an unexpected error. Your saved resume data remains safe.'}
            </p>
            <p className="mt-gutter-sm px-gutter-sm py-gutter-xs rounded bg-light-surface-container dark:bg-dark-surface-container-high font-mono text-mono-xs text-light-error dark:text-dark-error break-words">
              {this.state.errorMessage}
            </p>
          </div>
          <Button variant="primary" icon="refresh" onClick={this.handleReset}>
            Try again
          </Button>
        </div>
      </div>
    );
  }
}
