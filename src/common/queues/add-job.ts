import type { JobsOptions, Queue } from 'bullmq';

/** How long a caller waits for Redis to take a job before giving up on it. */
export const ENQUEUE_TIMEOUT_MS = 5000;

/**
 * Adds a job, but stops waiting after 5 s: with Redis down BullMQ would otherwise wait for it
 * to come back, holding up the request (a checkout, a sign-up) that queued the job.
 */
export async function addJob<T>(
  queue: Queue<T>,
  name: string,
  data: T,
  options: JobsOptions = {},
): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error('Redis did not answer in time')),
      ENQUEUE_TIMEOUT_MS,
    );
  });
  try {
    // BullMQ's types want the queue's own name type; any name works at runtime.
    await Promise.race([
      (queue as unknown as Queue).add(name, data, options),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
  }
}
