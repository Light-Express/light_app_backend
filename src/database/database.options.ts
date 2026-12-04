import type { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import type { Env } from '../config/env';
import { SnakeNamingStrategy } from './snake-naming.strategy';

/**
 * `pg` treats sslmode=require (what Neon hands out) as full certificate verification but warns
 * that this will change. Asking for verify-full keeps verification on and silences the warning.
 */
export function normalizeDatabaseUrl(value: string): string {
  const url = new URL(value);
  if (url.searchParams.get('sslmode') === 'require') {
    url.searchParams.set('sslmode', 'verify-full');
  }
  return url.toString();
}

/** Connection settings shared by the running app and the migration CLI. */
export function databaseOptions(
  env: Env,
  url = env.DATABASE_URL,
): PostgresConnectionOptions {
  return {
    type: 'postgres',
    url: normalizeDatabaseUrl(url),
    poolSize: env.DB_POOL_SIZE,
    // A suspended Neon compute needs a moment to wake up.
    connectTimeoutMS: 15_000,
    namingStrategy: new SnakeNamingStrategy(),
    uuidExtension: 'pgcrypto',
    synchronize: false,
  };
}
