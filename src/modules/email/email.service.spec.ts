import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { jest } from '@jest/globals';
import type { Transporter } from 'nodemailer';
import { EmailService } from './email.service';

const config = {
  get: (key: string) =>
    ({ MAIL_FROM: 'from@x.ng', SMTP_HOST: 'smtp', NODE_ENV: 'test' })[key],
} as unknown as ConfigService<never, true>;

const content = { subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' };

describe('EmailService', () => {
  it('sends from the configured address', async () => {
    const sendMail = jest.fn(() => Promise.resolve({}));
    await new EmailService({ sendMail } as unknown as Transporter, config).send(
      'a@x.ng',
      content,
    );
    expect(sendMail).toHaveBeenCalledWith({
      from: 'from@x.ng',
      to: 'a@x.ng',
      subject: 'Hi',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
  });

  it('logs a queued failure instead of throwing', async () => {
    const logged = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const sendMail = jest.fn(() => Promise.reject(new Error('down')));
    new EmailService({ sendMail } as unknown as Transporter, config).queue(
      'a@x.ng',
      content,
    );
    await new Promise((resolve) => setImmediate(resolve));
    expect(logged).toHaveBeenCalled();
  });
});
