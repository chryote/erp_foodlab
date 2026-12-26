import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from "react-router-dom";
import App from './App';
import './App.css';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { installGlobalErrorHandlers } from '@/lib/errorReporter';
import { initializeTheme } from '@/lib/theme';

const rootEl = document.getElementById('root') ?? document.getElementById('app');

if (rootEl) {
  initializeTheme();
  installGlobalErrorHandlers();
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <ErrorBoundary>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </ErrorBoundary>
    </React.StrictMode>
  );
}
