import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ContextMenuProvider } from './components/common/ContextMenuProvider';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary fallbackTitle="Une erreur globale a été détectée">
      <ContextMenuProvider>
        <App />
      </ContextMenuProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
