/**
 * Centralized, typed access to Vite environment variables. Mirrors the
 * backend's config/env.ts pattern so both services follow the same
 * convention for reading configuration.
 */
export const env = {
  // Production builds (e.g. Vercel) serve the API from the same origin under /api/v1,
  // which keeps the refresh cookie first-party. Local dev talks to the backend on :4000.
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.PROD ? '/api/v1' : 'http://localhost:4000/api/v1'),
  appName: import.meta.env.VITE_APP_NAME ?? 'PhishGuardX',
  isDevelopment: import.meta.env.VITE_ENV !== 'production'
} as const;
