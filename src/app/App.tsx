import { Provider } from 'react-redux';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { AppRouter } from './router';
import { store } from './store';

export function App() {
  return (
    <ErrorBoundary
      variant="page"
      title="Application error"
      description="Froggie Resume encountered an unexpected crash. Click Try again to recover."
    >
      <Provider store={store}>
        <AppRouter />
      </Provider>
    </ErrorBoundary>
  );
}

export default App;
