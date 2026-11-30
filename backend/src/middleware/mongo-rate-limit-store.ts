import mongoose from 'mongoose';
import type { ClientRateLimitInfo, Options, Store } from 'express-rate-limit';

/**
 * express-rate-limit store backed by MongoDB, so limits are shared by every
 * server instance. Required on serverless platforms (Vercel), where requests
 * are spread over many short-lived instances and an in-memory counter would
 * let an attacker spread guesses across them.
 *
 * Each key is one document { _id, hits, resetAt }; a TTL index on resetAt lets
 * MongoDB delete expired windows automatically.
 */
interface RateLimitDoc {
  _id: string;
  hits: number;
  resetAt: Date;
}

export class MongoRateLimitStore implements Store {
  windowMs = 15 * 60 * 1000;
  prefix: string;
  private indexReady: Promise<unknown> | null = null;

  constructor(prefix: string) {
    this.prefix = prefix;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  private get collection() {
    return mongoose.connection.collection<RateLimitDoc>('rate_limits');
  }

  private ensureIndex() {
    this.indexReady ??= this.collection.createIndex({ resetAt: 1 }, { expireAfterSeconds: 0 }).catch(() => undefined);
    return this.indexReady;
  }

  private key(key: string) {
    return `${this.prefix}:${key}`;
  }

  async get(key: string): Promise<ClientRateLimitInfo | undefined> {
    const doc = await this.collection.findOne({ _id: this.key(key), resetAt: { $gt: new Date() } });
    return doc ? { totalHits: doc.hits, resetTime: doc.resetAt } : undefined;
  }

  async increment(key: string): Promise<ClientRateLimitInfo> {
    await this.ensureIndex();
    const id = this.key(key);
    const now = new Date();
    // Count within the current window...
    const current = await this.collection.findOneAndUpdate(
      { _id: id, resetAt: { $gt: now } },
      { $inc: { hits: 1 } },
      { returnDocument: 'after' }
    );
    if (current) return { totalHits: current.hits, resetTime: current.resetAt };
    // ...or start a new window (missing or expired document)
    const resetAt = new Date(now.getTime() + this.windowMs);
    const fresh = await this.collection.findOneAndUpdate(
      { _id: id },
      { $set: { hits: 1, resetAt } },
      { upsert: true, returnDocument: 'after' }
    );
    return { totalHits: fresh?.hits ?? 1, resetTime: fresh?.resetAt ?? resetAt };
  }

  async decrement(key: string): Promise<void> {
    await this.collection.updateOne({ _id: this.key(key), hits: { $gt: 0 } }, { $inc: { hits: -1 } });
  }

  async resetKey(key: string): Promise<void> {
    await this.collection.deleteOne({ _id: this.key(key) });
  }
}
