import { Provider } from 'react-redux';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppRouter } from './router/AppRouter';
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
