import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { AppProvider } from './lib/app-context';
import { I18nProvider } from './lib/i18n';
import App from './App';
import './styles.css';

// The single-file preview has no server behind it, so it keeps the route in memory.
const Router = import.meta.env.VITE_PREVIEW ? MemoryRouter : BrowserRouter;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider><Router>
      <AppProvider>
        <App />
      </AppProvider>
    </Router></I18nProvider>
  </StrictMode>
);
