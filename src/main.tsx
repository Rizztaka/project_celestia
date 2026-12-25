import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { installGlobalErrorHandlers } from './services/global-error-handler';

installGlobalErrorHandlers();

// Register cache-safe PWA service worker strictly in production on non-localhost origins
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const host = window.location.hostname;
  const isLocalHost = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  if (!isLocalHost) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Non-fatal: app runs normally without offline shell caching
      });
    });
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
