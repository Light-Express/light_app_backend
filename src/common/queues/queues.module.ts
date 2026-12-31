import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { DEFAULT_JOB_OPTIONS, QUEUES, queuePrefix } from './queues';

/**
 * BullMQ on Redis (`REDIS_URL`). Registers the `emails` and `invoices` queues; their workers live
 * in the modules that own the work. Global so any module can inject a queue with
 * `@InjectQueue(QUEUES.emails)`.
 */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        connection: {
          url: config.get('REDIS_URL', { infer: true }),
          // BullMQ needs commands to wait out a reconnect instead of failing after 20 tries.
          maxRetriesPerRequest: null,
          // Upstash answers INFO slowly; skip ioredis's ready check and let BullMQ wait itself.
          enableReadyCheck: false,
        },
        prefix: queuePrefix(config.get('NODE_ENV', { infer: true })),
        defaultJobOptions: DEFAULT_JOB_OPTIONS,
      }),
    }),
    BullModule.registerQueue(
      { name: QUEUES.emails },
      { name: QUEUES.invoices },
    ),
  ],
  exports: [BullModule],
})
export class QueuesModule {}
