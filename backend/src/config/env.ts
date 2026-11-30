import 'dotenv/config';

/**
 * Centralized, typed access to environment variables.
 *
 * Milestone 0 only read boot-level variables. Milestone 1 adds the
 * database connection string and JWT signing secrets, since auth now
 * depends on both. Variables still unused by any milestone (threat-intel
 * API keys, AI_SERVICE_URL, etc.) remain undocumented here on purpose -
 * validating them now would fail the server for features that don't
 * exist yet, violating the "implement only the requested milestone" rule.
 */
interface AppConfig {
  port: number;
  nodeEnv: 'development' | 'production' | 'test';
  /** First allowed origin (kept for backwards compatibility). */
  corsOrigin: string;
  /** All allowed browser origins (CORS_ORIGIN may be a comma-separated list). */
  corsOrigins: string[];
  logLevel: string;
  mongodbUri: string;
  aiServiceUrl: string;
  /** auto = Python service with embedded fallback; embedded = in-process only; service = Python only */
  aiMode: 'auto' | 'embedded' | 'service';
  /** SameSite for the refresh cookie. "lax" when the web app and API share an origin (default). */
  cookieSameSite: 'lax' | 'strict' | 'none';
  /** Number of reverse-proxy hops to trust for client IPs (Vercel/Render/Nginx). */
  trustProxy: number;
  /** Optional threat-intel providers; features degrade gracefully when blank. */
  threatIntel: {
    virusTotalKey: string;
    abuseIpDbKey: string;
  };
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessExpiry: string;
    refreshExpiry: string;
  };
}

function requireEnv(name: string, fallback?: string): string {
  // An empty value (e.g. "JWT_ACCESS_SECRET=" copied from .env.example) counts as missing.
  const raw = process.env[name];
  const value = raw !== undefined && raw.trim() !== '' ? raw.trim() : fallback;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function requireSecret(name: string): string {
  const value = requireEnv(name);
  if (process.env.NODE_ENV === 'production' && value.length < 32) {
    throw new Error(`${name} must be at least 32 characters in production`);
  }
  return value;
}

function oneOf<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  const value = requireEnv(name, fallback).toLowerCase() as T;
  if (!allowed.includes(value)) throw new Error(`${name} must be one of: ${allowed.join(', ')}`);
  return value;
}

const corsOrigins = requireEnv('CORS_ORIGIN', 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

export const config: AppConfig = {
  port: Number(requireEnv('PORT', '4000')),
  nodeEnv: (requireEnv('NODE_ENV', 'development') as AppConfig['nodeEnv']),
  corsOrigin: corsOrigins[0],
  corsOrigins,
  logLevel: requireEnv('LOG_LEVEL', 'info'),
  mongodbUri: requireEnv('MONGODB_URI', 'mongodb://localhost:27017/phishguardx'),
  aiServiceUrl: requireEnv('AI_SERVICE_URL', 'http://localhost:8000'),
  aiMode: oneOf('AI_MODE', ['auto', 'embedded', 'service'] as const, 'auto'),
  cookieSameSite: oneOf('COOKIE_SAMESITE', ['lax', 'strict', 'none'] as const, 'lax'),
  trustProxy: Number(requireEnv('TRUST_PROXY', '1')),
  threatIntel: {
    virusTotalKey: process.env.VIRUSTOTAL_API_KEY ?? '',
    abuseIpDbKey: process.env.ABUSEIPDB_API_KEY ?? ''
  },
  jwt: {
    accessSecret: requireSecret('JWT_ACCESS_SECRET'),
    refreshSecret: requireSecret('JWT_REFRESH_SECRET'),
    accessExpiry: requireEnv('JWT_ACCESS_EXPIRY', '15m'),
    refreshExpiry: requireEnv('JWT_REFRESH_EXPIRY', '7d')
  }
};

