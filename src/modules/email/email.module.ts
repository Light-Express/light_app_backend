import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import type { Env } from '../../config/env';
import { EMAIL_TRANSPORT, EmailService } from './email.service';

/** Outgoing email. Internal only: there is deliberately no HTTP route that sends mail. */
@Module({
  providers: [
    {
      provide: EMAIL_TRANSPORT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const host = config.get('SMTP_HOST', { infer: true });
        if (!host) return nodemailer.createTransport({ jsonTransport: true });
        const port = config.get('SMTP_PORT', { infer: true });
        return nodemailer.createTransport({
          host,
          port,
          secure: port === 465,
          auth: {
            user: config.get('SMTP_USER', { infer: true }),
            pass: config.get('SMTP_PASSWORD', { infer: true }),
          },
        });
      },
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
