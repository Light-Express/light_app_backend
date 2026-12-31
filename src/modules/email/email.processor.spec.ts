import { Logger } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { jest } from '@jest/globals';
import type { Job } from 'bullmq';
import { EVENTS } from '../../domain';
import { EmailProcessor } from './email.processor';
import type { EmailService } from './email.service';
import type { EmailJob } from './sender/email-sender.port';

const data: EmailJob = {
  to: 'a@x.ng',
  subject: 'Hi',
  html: '<p>Hi</p>',
  text: 'Hi',
};
const jobAfter = (attemptsMade: number, tag?: string) =>
  ({
    data: { ...data, tag },
    attemptsMade,
    opts: { attempts: 5 },
  }) as unknown as Job<EmailJob>;

const emitted: [string, unknown][] = [];
const emitter = {
  emit: (name: string, payload: unknown) => emitted.push([name, payload]),
} as unknown as EventEmitter2;

const processorWith = (send: (email: EmailJob) => Promise<void>) =>
  new EmailProcessor({ send } as unknown as EmailService, emitter);

afterEach(() => {
  jest.restoreAllMocks();
  emitted.length = 0;
});

describe('EmailProcessor', () => {
  it('sends the queued email', async () => {
    const send = jest.fn((_email: EmailJob) => Promise.resolve());
    await processorWith(send).process(jobAfter(0));
    expect(send).toHaveBeenCalledWith(expect.objectContaining(data));
  });

  it('lets a failure throw so BullMQ retries', async () => {
    await expect(
      processorWith(() => Promise.reject(new Error('ZeptoMail down'))).process(
        jobAfter(0),
      ),
    ).rejects.toThrow('ZeptoMail down');
  });

  it('logs only when the last try fails', () => {
    const logged = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const processor = processorWith(() => Promise.resolve());
    processor.onFailed(jobAfter(2), new Error('down'));
    expect(logged).not.toHaveBeenCalled();
    processor.onFailed(jobAfter(5), new Error('down'));
    expect(logged).toHaveBeenCalledWith('Gave up on "Hi" after 5 tries: down');
  });

  it('announces tagged emails only', () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const processor = processorWith(() => Promise.resolve());
    processor.onCompleted(jobAfter(1));
    processor.onFailed(jobAfter(5), new Error('down'));
    expect(emitted).toEqual([]);

    processor.onCompleted(jobAfter(1, 'invoice:1'));
    processor.onFailed(jobAfter(2, 'invoice:2'), new Error('down'));
    processor.onFailed(jobAfter(5, 'invoice:3'), new Error('down'));
    expect(emitted).toEqual([
      [EVENTS.emailSent, { tag: 'invoice:1', attempts: 1 }],
      [EVENTS.emailGaveUp, { tag: 'invoice:3', attempts: 5, error: 'down' }],
    ]);
  });
});
