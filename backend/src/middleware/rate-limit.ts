import type { Request } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { config } from '../config/env';
import { MongoRateLimitStore } from './mongo-rate-limit-store';

/**
 * Client IP for rate limiting. On Vercel, x-vercel-forwarded-for / x-real-ip
 * are set by Vercel's edge and cannot be spoofed by the client; elsewhere we
 * rely on Express' trust-proxy handling of X-Forwarded-For (req.ip).
 */
function clientKey(req: Request): string {
  const vercelIp = process.env.VERCEL ? String(req.headers['x-vercel-forwarded-for'] ?? req.headers['x-real-ip'] ?? '') : '';
  const ip = vercelIp.split(',')[0].trim() || req.ip || 'unknown';
  // Collapse IPv6 addresses to their /56 prefix so one client can't rotate through addresses
  return ipKeyGenerator(ip);
}

function limiter(windowMinutes: number, limit: number, message: string, shared: boolean, name: string) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: clientKey,
    // Shared (MongoDB) counters for security-critical limits; in-memory is fine for coarse caps
    store: shared ? new MongoRateLimitStore(name) : undefined,
    // If the store is unreachable, let the request through rather than locking everyone out
    passOnStoreError: true,
    // The Jest suite fires many auth requests from one IP
    skip: () => config.nodeEnv === 'test',
    handler: (_req, res) => {
      res.status(429).json({ success: false, error: { message, code: 'RATE_LIMITED' } });
    }
  });
}

/** Brute-force protection for credential endpoints (per client IP, shared across instances). */
export const credentialLimiter = limiter(15, 20, 'Too many sign-in attempts. Please wait 15 minutes and try again.', true, 'cred');

/** Looser cap for session refresh / logout. */
export const sessionLimiter = limiter(15, 300, 'Too many requests. Please slow down.', false, 'session');

/** Overall API cap per IP to blunt scripted abuse of the scanning endpoints. */
export const apiLimiter = limiter(15, 1500, 'Too many requests. Please try again in a few minutes.', false, 'api');
