import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { QUEUES } from '../../common/queues/queues';
import type { EmailContent } from './email.types';
import { EmailSender, type OutgoingEmail } from './sender/email-sender.port';

/** How long a request waits for Redis to take the job before giving up on it. */
const ENQUEUE_TIMEOUT_MS = 5000;

/** The job name on the `emails` queue. */
export const SEND_EMAIL_JOB = 'send';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    private readonly sender: EmailSender,
    @InjectQueue(QUEUES.emails) private readonly emails: Queue<OutgoingEmail>,
  ) {}

  /** Sends now, throwing on failure. The `emails` worker uses this; others should `queue`. */
  async send(email: OutgoingEmail): Promise<void> {
    await this.sender.send(email);
  }

  /**
   * Puts the email on the `emails` queue, where a worker sends it with retries. Resolves once
   * Redis has the job, so "we sent a code" is true when the request answers. Never throws: if
   * Redis can't take it within 5 s the failure is logged and the request carries on.
   */
  async queue(to: string, content: EmailContent): Promise<void> {
    const email: OutgoingEmail = {
      to,
      subject: content.subject,
      html: content.html,
      text: content.text,
    };
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(
        () => reject(new Error('Redis did not answer in time')),
        ENQUEUE_TIMEOUT_MS,
      );
    });
    try {
      await Promise.race([this.emails.add(SEND_EMAIL_JOB, email), timeout]);
    } catch (error) {
      this.logger.error(
        `Could not queue "${content.subject}"`,
        error instanceof Error ? error.stack : String(error),
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
