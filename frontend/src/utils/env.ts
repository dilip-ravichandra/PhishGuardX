/**
 * Centralized, typed access to Vite environment variables. Mirrors the
 * backend's config/env.ts pattern so both services follow the same
 * convention for reading configuration.
 */

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

function isLocalUrl(url: string): boolean {
  try {
    return LOCAL_HOSTS.includes(new URL(url, 'http://placeholder').hostname);
  } catch {
    return false;
  }
}

function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  // Production builds (e.g. Vercel) serve the API from the same origin under /api/v1,
  // which keeps the refresh cookie first-party. Local dev talks to the backend on :4000.
  const fallback = import.meta.env.PROD ? '/api/v1' : 'http://localhost:4000/api/v1';
  if (!configured) return fallback;
  // Guard: a build that accidentally picked up a local .env must never make a deployed
  // site call the visitor's own machine - fall back to the same-origin API instead.
  if (typeof window !== 'undefined' && isLocalUrl(configured) && !LOCAL_HOSTS.includes(window.location.hostname)) {
    return '/api/v1';
  }
  return configured;
}

export const env = {
  apiBaseUrl: resolveApiBaseUrl(),
  appName: import.meta.env.VITE_APP_NAME ?? 'PhishGuardX',
  isDevelopment: import.meta.env.VITE_ENV !== 'production'
} as const;
