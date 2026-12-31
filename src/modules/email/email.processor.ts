import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import {
  QUEUES,
  WORKER_DRAIN_DELAY_SECONDS,
  WORKER_STALLED_INTERVAL_MS,
} from '../../common/queues/queues';
import { EmailService } from './email.service';
import type { OutgoingEmail } from './sender/email-sender.port';

/**
 * The `emails` worker: sends each queued email through ZeptoMail. A failure throws, so BullMQ
 * retries it (5 tries with growing gaps); the last failure is logged.
 */
@Processor(QUEUES.emails, {
  concurrency: 5,
  drainDelay: WORKER_DRAIN_DELAY_SECONDS,
  stalledInterval: WORKER_STALLED_INTERVAL_MS,
})
export class EmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailProcessor.name);

  constructor(private readonly emails: EmailService) {
    super();
  }

  async process(job: Job<OutgoingEmail>): Promise<void> {
    await this.emails.send(job.data);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<OutgoingEmail> | undefined, error: Error): void {
    if (!job) return;
    const attempts = job.opts.attempts ?? 1;
    if (job.attemptsMade < attempts) return;
    this.logger.error(
      `Gave up on "${job.data.subject}" after ${job.attemptsMade} tries: ${error.message}`,
    );
  }
}
