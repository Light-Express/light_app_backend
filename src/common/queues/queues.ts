import type { DefaultJobOptions } from 'bullmq';

/**
 * The BullMQ queues. Each has its own workers and retries, so a slow invoice never holds up a
 * sign-up code.
 */
export const QUEUES = {
  /** Every outgoing email. */
  emails: 'emails',
  /** Builds an invoice after a successful payment, then hands its email to `emails`. */
  invoices: 'invoices',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

/**
 * Retries with growing gaps (30 s, 1 min, 2 min, 4 min), then the job stays failed for a week so
 * support can see why. Finished jobs are dropped after a day to keep Redis small.
 */
export const DEFAULT_JOB_OPTIONS: DefaultJobOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 30_000 },
  removeOnComplete: { age: 24 * 60 * 60, count: 1000 },
  removeOnFail: { age: 7 * 24 * 60 * 60 },
};

/**
 * Keys are prefixed per environment ("lx:development", "lx:test", "lx:production"), so the tests
 * and a laptop can share one Redis with production without touching its jobs.
 */
export function queuePrefix(nodeEnv: string): string {
  return `lx:${nodeEnv}`;
}
