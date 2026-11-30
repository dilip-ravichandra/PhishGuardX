/**
 * Vercel serverless entry point for the PhishGuardX API.
 *
 * vercel.json rewrites every /api/* request here; Express then routes on the
 * original path (/api/v1/...). The web app and API share one origin, so the
 * httpOnly refresh cookie is first-party and silent session restore works.
 * The MongoDB connection is created once per warm instance and reused.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../backend/src/app';
import { connectDB } from '../backend/src/config/db';

const app = createApp();
let connecting: Promise<void> | null = null;

function ensureDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!connecting) {
    connecting = connectDB().catch((error) => {
      connecting = null; // allow the next request to retry
      throw error;
    });
  }
  return connecting;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    await ensureDatabase();
  } catch (error) {
    console.error('MongoDB connection failed', error instanceof Error ? error.message : error);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ success: false, error: { message: 'Database is unavailable. Please try again shortly.', code: 'DB_UNAVAILABLE' } }));
    return;
  }
  app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
