import { getQueueToken } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import { QUEUES } from '../src/common/queues/queues';
import { QueuesModule } from '../src/common/queues/queues.module';
import { validateEnv } from '../src/config/env';

/** Talks to the real Redis in REDIS_URL (from .env), under the "lx:test" prefix. */
describe('queues (e2e, real Redis)', () => {
  let moduleRef: TestingModule;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        QueuesModule,
      ],
    }).compile();
    await moduleRef.init();
  }, 30_000);

  afterAll(async () => {
    await moduleRef?.close();
  });

  it.each([QUEUES.emails, QUEUES.invoices])(
    'connects the %s queue under the test prefix and round-trips a job',
    async (name) => {
      const queue = moduleRef.get<Queue>(getQueueToken(name));
      expect(queue.opts.prefix).toBe('lx:test');
      await queue.waitUntilReady();

      // Delayed, so no worker could pick it up before it is removed.
      const job = await queue.add(
        'connection-check',
        { at: Date.now() },
        { delay: 60_000 },
      );
      expect(await queue.getJob(job.id!)).toBeDefined();
      await job.remove();
      expect(await queue.getJob(job.id!)).toBeUndefined();
    },
  );
});
