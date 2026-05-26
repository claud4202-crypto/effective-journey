import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter, BrowserRouter } from 'react-router-dom';
import App from './App';
import { setApiBase } from './api';
import './styles/index.css';

/**
 * Bootstrap the API base URL before React mounts.
 *
 * - In a regular browser served by Vite/Express, the relative `/api` path is
 *   proxied to the backend — no override needed.
 * - In Electron, `window.aurora.getConfig()` returns the user-configured
 *   server URL.
 * - In Capacitor, the bundled webview is loaded from a `capacitor://` /
 *   `file://` origin, so we read the override from
 *   `import.meta.env.VITE_AURORA_SERVER` (set at build time) or fall back to a
 *   stored preference.
 */
declare global {
  interface Window {
    aurora?: {
      getConfig: () => Promise<{ serverUrl: string; platform: string; version: string }>;
      setServer: (url: string) => Promise<{ ok: boolean }>;
      onChangeServer?: (cb: (current: string) => void) => void;
    };
    __AURORA_RUNTIME__?: { isDesktop?: boolean; platform?: string };
  }
}

async function bootstrap() {
  // Electron preload
  if (window.aurora?.getConfig) {
    try {
      const cfg = await window.aurora.getConfig();
      if (cfg?.serverUrl) setApiBase(`${cfg.serverUrl}/api`);
    } catch {
      /* ignore */
    }
  }

  // Vite-time override for Capacitor / standalone builds
  const buildOverride = (import.meta as unknown as { env: Record<string, string> }).env
    .VITE_AURORA_SERVER;
  if (!localStorage.getItem('lt:apiBase') && buildOverride) {
    setApiBase(`${buildOverride.replace(/\/$/, '')}/api`);
  }

  const Router = window.__AURORA_RUNTIME__?.isDesktop ? HashRouter : BrowserRouter;

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <Router>
        <App />
      </Router>
    </React.StrictMode>,
  );
}

bootstrap();
