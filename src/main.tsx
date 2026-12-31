import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';
import { installGlobalErrorHandlers } from './utils/errorLog';
import { reloadIfNewVersion } from './utils/updateCheck';

installGlobalErrorHandlers();

// Unregister any lingering Service Workers to avoid stale cache, redirect, or iframe conflicts
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    for (const registration of registrations) {
      registration.unregister().catch(() => {});
    }
  }).catch(() => {});
}

function renderApp() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}

// Skips itself in development (there is no assets/index-*.js script)
reloadIfNewVersion().then((isReloading) => {
  if (!isReloading) renderApp();
});
