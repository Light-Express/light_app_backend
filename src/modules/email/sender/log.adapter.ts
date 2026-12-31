import { Logger } from '@nestjs/common';
import { EmailSender, type OutgoingEmail } from './email-sender.port';

/**
 * Development without `ZEPTO_API_KEY`: nothing leaves the machine; the text is printed so
 * developers can read sign-up codes. Never used in production (the key is required there).
 */
export class LogEmailSender extends EmailSender {
  private readonly logger = new Logger('Email');

  send(email: OutgoingEmail): Promise<void> {
    this.logger.log(
      `Email not sent (no ZEPTO_API_KEY). To ${email.to}: ${email.text}`,
    );
    return Promise.resolve();
  }
}
