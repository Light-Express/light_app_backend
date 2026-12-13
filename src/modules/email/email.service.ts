import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Transporter } from 'nodemailer';
import type { Env } from '../../config/env';
import type { EmailContent } from './email.types';

export const EMAIL_TRANSPORT = Symbol('EMAIL_TRANSPORT');

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    @Inject(EMAIL_TRANSPORT) private readonly transporter: Transporter,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async send(to: string, content: EmailContent): Promise<void> {
    await this.transporter.sendMail({
      from: this.config.get('MAIL_FROM', { infer: true }),
      to,
      subject: content.subject,
      html: content.html,
      text: content.text,
    });
    // Without SMTP, print the message so developers can read OTP codes.
    if (
      !this.config.get('SMTP_HOST', { infer: true }) &&
      this.config.get('NODE_ENV', { infer: true }) === 'development'
    ) {
      this.logger.log(
        `Email not sent (no SMTP_HOST). To ${to}: ${content.text}`,
      );
    }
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
