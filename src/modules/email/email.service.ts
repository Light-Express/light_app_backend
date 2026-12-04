import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Transporter } from 'nodemailer';
import type { Env } from '../../config/env';

export const EMAIL_TRANSPORT = Symbol('EMAIL_TRANSPORT');

export interface Email {
  to: string;
  subject: string;
  html: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    @Inject(EMAIL_TRANSPORT) private readonly transporter: Transporter,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async send(email: Email): Promise<void> {
    await this.transporter.sendMail({
      from: this.config.get('MAIL_FROM', { infer: true }),
      ...email,
    });
    // Without SMTP, print the message so developers can read OTP codes.
    if (
      !this.config.get('SMTP_HOST', { infer: true }) &&
      this.config.get('NODE_ENV', { infer: true }) === 'development'
    ) {
      this.logger.log(
        `Email not sent (no SMTP_HOST). To ${email.to}: ${email.subject} | ${email.html}`,
      );
    }
  }

  /** Fire and forget: the request does not wait, and a failure is logged. */
  queue(email: Email): void {
    void this.send(email).catch((error: unknown) => {
      this.logger.error(
        `Failed to send "${email.subject}"`,
        error instanceof Error ? error.stack : String(error),
      );
    });
  }
}
