import { Logger } from '@nestjs/common';
import { jest } from '@jest/globals';
import { EmailService } from './email.service';
import type { EmailSender, OutgoingEmail } from './sender/email-sender.port';

const content = { subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' };

const senderThat = (send: (email: OutgoingEmail) => Promise<void>) =>
  ({ send }) as unknown as EmailSender;

describe('EmailService', () => {
  it('hands the email to the sender', async () => {
    const send = jest.fn((_email: OutgoingEmail) => Promise.resolve());
    await new EmailService(senderThat(send)).send('a@x.ng', content);
    expect(send).toHaveBeenCalledWith({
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
    const send = () => Promise.reject(new Error('down'));
    new EmailService(senderThat(send)).queue('a@x.ng', content);
    await new Promise((resolve) => setImmediate(resolve));
    expect(logged).toHaveBeenCalled();
  });
});
