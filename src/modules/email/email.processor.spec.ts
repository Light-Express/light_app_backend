import { Logger } from '@nestjs/common';
import { jest } from '@jest/globals';
import type { Job } from 'bullmq';
import { EmailProcessor } from './email.processor';
import type { EmailService } from './email.service';
import type { OutgoingEmail } from './sender/email-sender.port';

const data: OutgoingEmail = {
  to: 'a@x.ng',
  subject: 'Hi',
  html: '<p>Hi</p>',
  text: 'Hi',
};
const jobAfter = (attemptsMade: number) =>
  ({
    data,
    attemptsMade,
    opts: { attempts: 5 },
  }) as unknown as Job<OutgoingEmail>;

afterEach(() => jest.restoreAllMocks());

describe('EmailProcessor', () => {
  it('sends the queued email', async () => {
    const send = jest.fn((_email: OutgoingEmail) => Promise.resolve());
    await new EmailProcessor({ send } as unknown as EmailService).process(
      jobAfter(0),
    );
    expect(send).toHaveBeenCalledWith(data);
  });

  it('lets a failure throw so BullMQ retries', async () => {
    const send = () => Promise.reject(new Error('ZeptoMail down'));
    await expect(
      new EmailProcessor({ send } as unknown as EmailService).process(
        jobAfter(0),
      ),
    ).rejects.toThrow('ZeptoMail down');
  });

  it('logs only when the last try fails', () => {
    const logged = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const processor = new EmailProcessor({} as EmailService);
    processor.onFailed(jobAfter(2), new Error('down'));
    expect(logged).not.toHaveBeenCalled();
    processor.onFailed(jobAfter(5), new Error('down'));
    expect(logged).toHaveBeenCalledWith('Gave up on "Hi" after 5 tries: down');
  });
});
