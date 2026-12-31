import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Job } from 'bullmq';
import {
  QUEUES,
  WORKER_DRAIN_DELAY_SECONDS,
  WORKER_STALLED_INTERVAL_MS,
} from '../../common/queues/queues';
import {
  EVENTS,
  type EmailGaveUpEvent,
  type EmailSentEvent,
} from '../../domain';
import { EmailService } from './email.service';
import type { EmailJob } from './sender/email-sender.port';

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

  constructor(
    private readonly emails: EmailService,
    private readonly emitter: EventEmitter2,
  ) {
    super();
  }

  async process(job: Job<EmailJob>): Promise<void> {
    await this.emails.send(job.data);
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job<EmailJob>): void {
    if (!job.data.tag) return;
    const event: EmailSentEvent = {
      tag: job.data.tag,
      attempts: job.attemptsMade,
    };
    this.emitter.emit(EVENTS.emailSent, event);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<EmailJob> | undefined, error: Error): void {
    if (!job) return;
    const attempts = job.opts.attempts ?? 1;
    if (job.attemptsMade < attempts) return;
    this.logger.error(
      `Gave up on "${job.data.subject}" after ${job.attemptsMade} tries: ${error.message}`,
    );
    if (!job.data.tag) return;
    const event: EmailGaveUpEvent = {
      tag: job.data.tag,
      attempts: job.attemptsMade,
      error: error.message,
    };
    this.emitter.emit(EVENTS.emailGaveUp, event);
  }
}
