import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { jest } from '@jest/globals';
import type { Queue } from 'bullmq';
import type { Env } from '../../config/env';
import { LOGO_PNG_BASE64 } from './brand/logo';
import { EmailService, SEND_EMAIL_JOB } from './email.service';
import type { EmailSender, OutgoingEmail } from './sender/email-sender.port';

const content = { subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' };
const email: OutgoingEmail = {
  to: 'a@x.ng',
  subject: 'Hi',
  html: '<p>Hi</p>',
  text: 'Hi',
};

const serviceWith = (
  add: (
    name: string,
    data: OutgoingEmail,
    options: unknown,
  ) => Promise<unknown>,
  send: (email: OutgoingEmail) => Promise<void> = () => Promise.resolve(),
) =>
  new EmailService(
    { send } as unknown as EmailSender,
    { add } as unknown as Queue<OutgoingEmail>,
    { get: () => 'support@example.com' } as unknown as ConfigService<Env, true>,
  );

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('EmailService', () => {
  it('queues the email on the emails queue', async () => {
    const add = jest.fn((_name: string, _data: OutgoingEmail) =>
      Promise.resolve({}),
    );
    expect(await serviceWith(add).queue('a@x.ng', content)).toBe(true);
    expect(add).toHaveBeenCalledWith(SEND_EMAIL_JOB, email, {
      jobId: undefined,
    });
  });

  it('passes a tag and a fixed job id when asked', async () => {
    const add = jest.fn(
      (_name: string, _data: OutgoingEmail, _options: unknown) =>
        Promise.resolve({}),
    );
    await serviceWith(add).queue('a@x.ng', content, {
      tag: 'invoice:1',
      jobId: 'invoice-email-1',
    });
    expect(add).toHaveBeenCalledWith(
      SEND_EMAIL_JOB,
      { ...email, tag: 'invoice:1' },
      { jobId: 'invoice-email-1' },
    );
  });

  it('logs instead of throwing when Redis refuses the job', async () => {
    const logged = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const queued = await serviceWith(() =>
      Promise.reject(new Error('down')),
    ).queue('a@x.ng', content);
    expect(queued).toBe(false);
    expect(logged).toHaveBeenCalled();
  });

  it('stops waiting after 5 seconds when Redis does not answer', async () => {
    jest.useFakeTimers();
    const logged = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const queued = serviceWith(() => new Promise(() => undefined)).queue(
      'a@x.ng',
      content,
    );
    await jest.advanceTimersByTimeAsync(5000);
    await queued;
    expect(logged).toHaveBeenCalled();
  });

  it('sends straight through the sender for the worker', async () => {
    const send = jest.fn((_email: OutgoingEmail) => Promise.resolve());
    await serviceWith(() => Promise.resolve({}), send).send(email);
    expect(send).toHaveBeenCalledWith(email);
  });

  it('attaches the logo when the email shows it', async () => {
    const send = jest.fn((_email: OutgoingEmail) => Promise.resolve());
    const branded = { ...email, html: '<img src="cid:lx-logo">' };
    await serviceWith(() => Promise.resolve({}), send).send(branded);
    expect(send).toHaveBeenCalledWith({
      ...branded,
      inlineImages: [
        { cid: 'lx-logo', mimeType: 'image/png', base64: LOGO_PNG_BASE64 },
      ],
    });
  });
});
