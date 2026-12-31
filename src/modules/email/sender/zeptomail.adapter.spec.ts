import { jest } from '@jest/globals';
import { ZeptoMailSender } from './zeptomail.adapter';

const settings = {
  apiKey: 'secret-token',
  apiUrl: 'https://cpaas.zoho.com/v1.1/email',
  fromAddress: 'no-reply@limelightcouriers.com.ng',
  fromName: 'Light Express',
  replyTo: 'support@limelightcouriers.com.ng',
};
const email = {
  to: 'ada@example.com',
  subject: 'Verify your email',
  html: '<p>Code 123456</p>',
  text: 'Code 123456',
};

const reply = (body: unknown, status: number) =>
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(body), { status }));

afterEach(() => jest.restoreAllMocks());

describe('ZeptoMailSender', () => {
  it('posts the email to the API with the key and reply-to', async () => {
    const fetchMock = reply({ message: 'OK' }, 201);
    await new ZeptoMailSender(settings).send(email);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://cpaas.zoho.com/v1.1/email');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Zoho-enczapikey secret-token',
    );
    expect(JSON.parse(init.body as string)).toEqual({
      from: {
        address: 'no-reply@limelightcouriers.com.ng',
        name: 'Light Express',
      },
      to: [{ email_address: { address: 'ada@example.com' } }],
      reply_to: [
        { address: 'support@limelightcouriers.com.ng', name: 'Light Express' },
      ],
      subject: 'Verify your email',
      htmlbody: '<p>Code 123456</p>',
      textbody: 'Code 123456',
    });
  });

  it('keeps a key that already has its prefix', async () => {
    const fetchMock = reply({ message: 'OK' }, 201);
    await new ZeptoMailSender({
      ...settings,
      apiKey: 'Zoho-enczapikey secret-token',
    }).send(email);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Zoho-enczapikey secret-token',
    );
  });

  it('leaves out reply-to when none is set', async () => {
    const fetchMock = reply({ message: 'OK' }, 201);
    await new ZeptoMailSender({ ...settings, replyTo: '' }).send(email);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).not.toHaveProperty('reply_to');
  });

  it("throws with ZeptoMail's reason and never the key", async () => {
    reply(
      {
        error: {
          code: 'TM_4001',
          message: 'Invalid API Token found',
          details: [{ message: 'Sender address not verified' }],
        },
      },
      401,
    );
    const error = (await new ZeptoMailSender(settings)
      .send(email)
      .then(() => new Error('sent'))
      .catch((thrown: unknown) => thrown)) as Error;
    expect(error.message).toBe(
      'ZeptoMail refused "Verify your email": HTTP 401 Sender address not verified',
    );
    expect(error.message).not.toContain('secret-token');
  });

  it('sends inline images for the logo', async () => {
    const fetchMock = reply({ message: 'OK' }, 201);
    await new ZeptoMailSender(settings).send({
      ...email,
      inlineImages: [{ cid: 'lx-logo', mimeType: 'image/png', base64: 'AAAA' }],
    });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string).inline_images).toEqual([
      { cid: 'lx-logo', mime_type: 'image/png', content: 'AAAA' },
    ]);
  });
});
