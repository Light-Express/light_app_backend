import { Injectable, Logger } from '@nestjs/common';
import type { EmailContent } from './email.types';
import { EmailSender } from './sender/email-sender.port';

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly sender: EmailSender) {}

  async send(to: string, content: EmailContent): Promise<void> {
    await this.sender.send({
      to,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });
  }

  /** Fire and forget: the request does not wait, and a failure is logged. */
  queue(to: string, content: EmailContent): void {
    void this.send(to, content).catch((error: unknown) => {
      this.logger.error(
        `Failed to send "${content.subject}"`,
        error instanceof Error ? error.stack : String(error),
      );
    });
  }
}
