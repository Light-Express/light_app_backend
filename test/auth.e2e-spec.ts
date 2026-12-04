import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { initializeTransactionalContext } from 'typeorm-transactional';
import { configureApp } from '../src/app.setup';

/**
 * The whole auth flow against a real PostgreSQL. Runs only when TEST_DATABASE_URL points at an
 * EMPTY, THROWAWAY database: its tables are dropped. It never uses DATABASE_URL from .env.
 */
const testUrl = process.env.TEST_DATABASE_URL;
const suite = testUrl ? describe : describe.skip;

suite('auth flow (e2e, real database)', () => {
  let app: NestExpressApplication;
  const inbox: { to: string; text: string }[] = [];
  const email = `ada-${randomUUID()}@example.com`;
  const newEmail = `new-${email}`;
  let accessToken: string;
  let refreshToken: string;

  const http = () => request(app.getHttpServer());
  const post = (path: string, body: object, token?: string) => {
    const call = http().post(`/api/v1${path}`);
    if (token) call.auth(token, { type: 'bearer' });
    return call.send(body);
  };
  const me = (token = accessToken) =>
    http().get('/api/v1/me').auth(token, { type: 'bearer' });
  const patchMe = (body: object) =>
    http().patch('/api/v1/me').auth(accessToken, { type: 'bearer' }).send(body);

  /** The latest code emailed to an address. */
  const codeFor = async (to: string) => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    const mail = inbox
      .filter((m) => m.to === to && /\d{6}/.test(m.text))
      .at(-1);
    if (!mail) throw new Error(`No code was emailed to ${to}`);
    return /\d{6}/.exec(mail.text)![0];
  };
  const wrong = (code: string) => (code === '000000' ? '111111' : '000000');
  /** Lets the next code be sent without waiting a minute. */
  const skipCooldown = () =>
    app.get(DataSource).query('UPDATE otp_codes SET last_sent_at = NULL');

  beforeAll(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      DATABASE_URL: testUrl,
      DATABASE_DIRECT_URL: '',
      SMTP_HOST: '',
    });
    initializeTransactionalContext();
    const { AppModule } = await import('../src/app.module.js');
    const { EMAIL_TRANSPORT } =
      await import('../src/modules/email/email.service.js');
    const { CreateUsersTable1796410600451 } =
      await import('../src/database/migrations/1796410600451-CreateUsersTable.js');
    const { CreateAuthTables1796413429877 } =
      await import('../src/database/migrations/1796413429877-CreateAuthTables.js');
    const { databaseOptions } =
      await import('../src/database/database.options.js');
    const { validateEnv } = await import('../src/config/env.js');

    const migrator = new DataSource({
      ...databaseOptions(validateEnv(process.env)),
      migrations: [
        CreateUsersTable1796410600451,
        CreateAuthTables1796413429877,
      ],
    });
    await migrator.initialize();
    await migrator.runMigrations();
    await migrator.destroy();

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(EMAIL_TRANSPORT)
      .useValue({
        sendMail: (mail: { to: string; text: string }) => {
          inbox.push(mail);
          return Promise.resolve({});
        },
      })
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  const account = {
    fullName: 'Ada Obi',
    email,
    phone: '+2348012345678',
    password: 'Password1',
  };

  it('validates sign-up details', async () => {
    const response = await post('/auth/register', {
      ...account,
      password: 'short',
      phone: '12345',
    }).expect(422);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });

  it('registers, sends an unverified login to the code step, then verifies', async () => {
    await post('/auth/register', account).expect(201, { email });
    const unverified = await post('/auth/login', {
      email,
      password: account.password,
    }).expect(403);
    expect(unverified.body.code).toBe('EMAIL_NOT_VERIFIED');
    const repeat = await post('/auth/register', account).expect(429);
    expect(repeat.body.code).toBe('OTP_COOLDOWN');

    const code = await codeFor(email);
    const bad = await post('/auth/verify-email', {
      email,
      code: wrong(code),
    }).expect(400);
    expect(bad.body.message).toBe('Incorrect code. 4 attempts left.');

    const session = await post('/auth/verify-email', {
      email,
      code,
      purpose: 'VERIFY',
    }).expect(200);
    expect(session.body.user).toMatchObject({ email, fullName: 'Ada Obi' });
    expect(session.body.user).not.toHaveProperty('passwordHash');
    ({ accessToken, refreshToken } = session.body);

    const taken = await post('/auth/register', {
      ...account,
      email: email.toUpperCase(),
    }).expect(409);
    expect(taken.body.code).toBe('EMAIL_TAKEN');
  });

  it('serves and updates the profile', async () => {
    await me().expect(200);
    const updated = await patchMe({
      themePref: 'dark',
      fullName: 'Ada N. Obi',
    });
    expect(updated.body).toMatchObject({
      themePref: 'dark',
      fullName: 'Ada N. Obi',
    });
    await patchMe({ role: 'ADMIN' }).expect(422);
    const upload = await http()
      .patch('/api/v1/me')
      .auth(accessToken, { type: 'bearer' })
      .field('payload', '{}')
      .expect(415);
    expect(upload.body.code).toBe('UPLOADS_UNAVAILABLE');
  });

  it('rotates refresh tokens and ends the session when an old one is replayed', async () => {
    const first = await post('/auth/refresh', { refreshToken }).expect(200);
    // A lost response: the previous token still works for a few seconds.
    const retry = await post('/auth/refresh', { refreshToken }).expect(200);
    const latest = await post('/auth/refresh', {
      refreshToken: retry.body.refreshToken,
    }).expect(200);
    // `first` was superseded twice over: treat it as stolen.
    await post('/auth/refresh', {
      refreshToken: first.body.refreshToken,
    }).expect(401);
    const dead = await post('/auth/refresh', {
      refreshToken: latest.body.refreshToken,
    }).expect(401);
    expect(dead.body.code).toBe('INVALID_REFRESH');
  });

  it('logs in with a password and rejects wrong ones', async () => {
    const bad = await post('/auth/login', { email, password: 'nope' }).expect(
      401,
    );
    expect(bad.body.code).toBe('INVALID_CREDENTIALS');
    const ok = await post('/auth/login', {
      email,
      password: account.password,
    }).expect(200);
    ({ accessToken, refreshToken } = ok.body);
  });

  it('locks a login code after five wrong guesses, for real and unknown emails alike', async () => {
    for (const address of [email, `nobody-${email}`]) {
      await post('/auth/login/otp/request', { email: address }).expect(200, {
        message: 'If an account exists, we sent a code',
      });
      for (let i = 0; i < 4; i += 1) {
        await post('/auth/login/otp/verify', {
          email: address,
          code: '000000',
        });
      }
      const locked = await post('/auth/login/otp/verify', {
        email: address,
        code: '000000',
      });
      expect(locked.body.code).toBe('OTP_LOCKED');
      expect(locked.body.details.retryAfterSeconds).toBeGreaterThan(0);
    }
    expect(inbox.some((m) => m.to === `nobody-${email}`)).toBe(false);
  });

  it('logs in with an emailed code', async () => {
    await app
      .get(DataSource)
      .query('UPDATE otp_codes SET locked_until = NULL, last_sent_at = NULL');
    await post('/auth/login/otp/request', { email }).expect(200);
    const code = await codeFor(email);
    await post('/auth/login/otp/verify', { email, code }).expect(200);
    await post('/auth/login/otp/verify', { email, code }).expect(400);
  });

  it('changes the password and signs out other devices', async () => {
    const other = await post('/auth/login', {
      email,
      password: account.password,
    });
    const refused = await patchMe({
      currentPassword: 'wrong',
      newPassword: 'Password2',
    }).expect(400);
    expect(refused.body.code).toBe('WRONG_PASSWORD');
    await patchMe({
      currentPassword: account.password,
      newPassword: 'Password2',
    }).expect(200, { ok: true });
    await post('/auth/refresh', {
      refreshToken: other.body.refreshToken,
    }).expect(401);
    const mine = await post('/auth/refresh', { refreshToken }).expect(200);
    ({ accessToken, refreshToken } = mine.body);
  });

  it('changes the email only after the new address is verified', async () => {
    await patchMe({ newEmail }).expect(200, { pendingEmail: newEmail });
    expect((await me()).body.email).toBe(email);
    await skipCooldown();
    await post(
      '/auth/otp/resend',
      { email: newEmail, purpose: 'CHANGE_EMAIL' },
      accessToken,
    ).expect(200);
    const code = await codeFor(newEmail);
    const body = { email: newEmail, code, purpose: 'CHANGE_EMAIL' };
    await post('/auth/verify-email', body).expect(401);
    const session = await post('/auth/verify-email', body, accessToken).expect(
      200,
    );
    expect(session.body.user.email).toBe(newEmail);
    ({ accessToken, refreshToken } = session.body);
  });

  it('resets a forgotten password and revokes every session', async () => {
    await post('/auth/password/forgot', { email: newEmail }).expect(200);
    const code = await codeFor(newEmail);
    await post('/auth/password/reset', {
      email: newEmail,
      code,
      newPassword: 'Password3',
    }).expect(200);
    await post('/auth/refresh', { refreshToken }).expect(401);
    const ok = await post('/auth/login', {
      email: newEmail,
      password: 'Password3',
    }).expect(200);
    ({ accessToken, refreshToken } = ok.body);
  });

  it('schedules and cancels deletion', async () => {
    const scheduled = await http()
      .delete('/api/v1/me')
      .auth(accessToken, { type: 'bearer' })
      .send({ reason: 'Other', password: 'Password3' })
      .expect(200);
    expect(scheduled.body.deletionScheduledFor).toBeTruthy();
    const cancelled = await patchMe({ cancelDeletion: true }).expect(200);
    expect(cancelled.body.deletionScheduledFor).toBeNull();
  });

  it('logs out', async () => {
    await post(
      '/auth/logout',
      { scope: 'DEVICE', refreshToken },
      accessToken,
    ).expect(204);
    await post('/auth/refresh', { refreshToken }).expect(401);
  });

  it('slows down password guessing', async () => {
    let last = 0;
    for (let i = 0; i < 12; i += 1) {
      last = (await post('/auth/login', { email: newEmail, password: 'x' }))
        .status;
    }
    expect(last).toBe(429);
  });
});
