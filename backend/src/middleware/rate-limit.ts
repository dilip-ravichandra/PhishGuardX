import rateLimit from 'express-rate-limit';
import { config } from '../config/env';

function limiter(windowMinutes: number, limit: number, message: string) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // The Jest suite fires many auth requests from one IP
    skip: () => config.nodeEnv === 'test',
    handler: (_req, res) => {
      res.status(429).json({ success: false, error: { message, code: 'RATE_LIMITED' } });
    }
  });
}

/** Brute-force protection for credential endpoints (per client IP). */
export const credentialLimiter = limiter(15, 20, 'Too many sign-in attempts. Please wait 15 minutes and try again.');

/** Looser cap for session refresh / logout. */
export const sessionLimiter = limiter(15, 300, 'Too many requests. Please slow down.');

/** Overall API cap per IP to blunt scripted abuse of the scanning endpoints. */
export const apiLimiter = limiter(15, 1500, 'Too many requests. Please try again in a few minutes.');
