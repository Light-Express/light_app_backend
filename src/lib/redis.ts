import { Redis } from '@upstash/redis';

export interface UpstashCredentials {
  url: string;
  token: string;
}

/** How long one Redis call may take before the caller falls back to the database. */
export const REDIS_TIMEOUT_MS = 1500;

/**
 * The Upstash Redis client (HTTP/REST, so no connection pool to manage). Values are JSON
 * serialized and parsed by the SDK. Create one per process and reuse it.
 */
export function createRedisClient({ url, token }: UpstashCredentials): Redis {
  return new Redis({
    url,
    token,
    // A cache must fail fast: one quick retry, then let the caller skip the cache.
    retry: { retries: 1, backoff: () => 100 },
    signal: () => AbortSignal.timeout(REDIS_TIMEOUT_MS),
    enableTelemetry: false,
  });
}

export type { Redis } from '@upstash/redis';
