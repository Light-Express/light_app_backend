import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import { addJob } from '../../common/queues/add-job';
import { QUEUES } from '../../common/queues/queues';
import type { Env } from '../../config/env';
import { LOGO_CID, LOGO_PNG_BASE64 } from './brand/logo';
import type { EmailContent, QueueEmailOptions } from './email.types';
import {
  type EmailJob,
  EmailSender,
  type OutgoingEmail,
} from './sender/email-sender.port';

/** The job name on the `emails` queue. */
export const SEND_EMAIL_JOB = 'send';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    private readonly sender: EmailSender,
    @InjectQueue(QUEUES.emails) private readonly emails: Queue<EmailJob>,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Where customers reach support; templates name it because the From address is no-reply. */
  get supportEmail(): string {
    return this.config.get('SUPPORT_EMAIL', { infer: true });
  }

  /**
   * Sends now, throwing on failure. The `emails` worker uses this; others should `queue`. The
   * logo is attached here, not when queued, so the job in Redis stays small.
   */
  async send(email: OutgoingEmail): Promise<void> {
    const outgoing: OutgoingEmail = {
      to: email.to,
      subject: email.subject,
      html: email.html,
      text: email.text,
    };
    if (email.html.includes(`cid:${LOGO_CID}`)) {
      outgoing.inlineImages = [
        { cid: LOGO_CID, mimeType: 'image/png', base64: LOGO_PNG_BASE64 },
      ];
    }
    await this.sender.send(outgoing);
  }

  /**
   * Puts the email on the `emails` queue, where a worker sends it with retries. Resolves once
   * Redis has the job, so "we sent a code" is true when the request answers. Never throws: if
   * Redis can't take it within 5 s the failure is logged and it resolves false.
   */
  async queue(
    to: string,
    content: EmailContent,
    options: QueueEmailOptions = {},
  ): Promise<boolean> {
    const job: EmailJob = {
      to,
      subject: content.subject,
      html: content.html,
      text: content.text,
    };
    if (options.tag) job.tag = options.tag;
    try {
      await addJob(this.emails, SEND_EMAIL_JOB, job, { jobId: options.jobId });
      return true;
    } catch (error) {
      this.logger.error(
        `Could not queue "${content.subject}"`,
        error instanceof Error ? error.stack : String(error),
      );
      return false;
    }
  }
}
