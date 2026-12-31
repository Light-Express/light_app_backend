import { DEFAULT_JOB_OPTIONS, QUEUES, queuePrefix } from './queues';

describe('queues', () => {
  it('keeps emails and invoices in separate queues', () => {
    expect(QUEUES.emails).not.toBe(QUEUES.invoices);
  });

  it('prefixes keys per environment', () => {
    expect(queuePrefix('production')).toBe('lx:production');
    expect(queuePrefix('test')).not.toBe(queuePrefix('development'));
  });

  it('retries with growing gaps, deletes finished jobs and keeps few failures', () => {
    expect(DEFAULT_JOB_OPTIONS).toMatchObject({
      attempts: 5,
      backoff: { type: 'exponential', delay: 30_000 },
      removeOnComplete: true,
      removeOnFail: { age: 259_200, count: 100 },
    });
  });
});
