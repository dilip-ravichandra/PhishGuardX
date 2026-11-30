import { isAxiosError } from 'axios';

/**
 * Extracts a human-readable message from a thrown error. Prefers the
 * backend's `{ success: false, error: { message } }` envelope on Axios
 * errors (e.g. "Invalid email or password") over Axios' generic
 * "Request failed with status code 401".
 */
export function extractErrorMessage(error: unknown): string | null {
  if (isAxiosError(error)) {
    const apiMessage = (error.response?.data as { error?: { message?: string } } | undefined)?.error?.message;
    if (apiMessage) return apiMessage;
    if (!error.response) return 'Cannot reach the PhishGuardX server. Is the backend running?';
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return null;
}
