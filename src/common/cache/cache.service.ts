import { Injectable, Logger } from '@nestjs/common';
import type { Redis } from '../../lib/redis';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

/**
 * Shared cache in Upstash Redis. Keys are namespaced by environment so development, tests and
 * production can share one database without reading each other's values.
 *
 * Failures never reach the caller: a Redis error is logged and treated as a miss, so the caller
 * reads the database instead. With no Redis configured (development without Upstash), every
 * read is a miss and writes do nothing.
 */
@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);

  constructor(
    private readonly redis: Redis | null,
    private readonly namespace: string,
  ) {}

  get enabled(): boolean {
    return this.redis !== null;
  }

  async get<T>(key: string): Promise<T | null> {
    if (!this.redis) return null;
    try {
      return await this.redis.get<T>(this.key(key));
    } catch (error) {
      this.warn('get', key, error);
      return null;
    }
  }

  async set(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (!this.redis) return;
    try {
      await this.redis.set(this.key(key), value, { ex: ttlSeconds });
    } catch (error) {
      this.warn('set', key, error);
    }
  }

  async delete(key: string): Promise<void> {
    if (!this.redis) return;
    try {
      await this.redis.del(this.key(key));
    } catch (error) {
      this.warn('delete', key, error);
    }
  }

  private key(key: string): string {
    return `${this.namespace}:${key}`;
  }

  private warn(operation: string, key: string, error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    this.logger.warn(`Cache ${operation} failed for "${key}": ${reason}`);
  }
}
