import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { createRedisClient, type Redis } from '../../lib/redis';
import { CacheService, REDIS_CLIENT } from './cache.service';

/** Provides the Upstash Redis client and `CacheService` to every module. */
@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): Redis | null => {
        const url = config.get('UPSTASH_REDIS_REST_URL', { infer: true });
        const token = config.get('UPSTASH_REDIS_REST_TOKEN', { infer: true });
        if (!url || !token) {
          new Logger('CacheModule').warn(
            'Upstash Redis is not configured: caching is off.',
          );
          return null;
        }
        return createRedisClient({ url, token });
      },
    },
    {
      provide: CacheService,
      inject: [REDIS_CLIENT, ConfigService],
      useFactory: (redis: Redis | null, config: ConfigService<Env, true>) =>
        new CacheService(
          redis,
          `le:${config.get('NODE_ENV', { infer: true })}`,
        ),
    },
  ],
  exports: [REDIS_CLIENT, CacheService],
})
export class CacheModule {}
