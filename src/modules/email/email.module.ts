import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { EmailService } from './email.service';
import { EmailSender } from './sender/email-sender.port';
import { LogEmailSender } from './sender/log.adapter';
import { ZeptoMailSender } from './sender/zeptomail.adapter';

/**
 * Outgoing email through ZeptoMail's API. Internal only: there is deliberately no HTTP route that
 * sends mail. Without `ZEPTO_API_KEY` (development) messages are printed instead.
 */
@Module({
  providers: [
    {
      provide: EmailSender,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const apiKey = config.get('ZEPTO_API_KEY', { infer: true });
        if (!apiKey) return new LogEmailSender();
        return new ZeptoMailSender({
          apiKey,
          apiUrl: config.get('ZEPTOMAIL_API_URL', { infer: true }),
          fromAddress: config.get('ZEPTO_NO_REPLY_EMAIL_FROM', { infer: true }),
          fromName: config.get('MAIL_FROM_NAME', { infer: true }),
          replyTo: config.get('ZEPTO_INFO_FROM_EMAIL', { infer: true }),
        });
      },
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
