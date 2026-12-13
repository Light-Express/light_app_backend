import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { initializeTransactionalContext } from 'typeorm-transactional';
import { configureApp } from '../src/app.setup';
import { migrateTestDatabase } from './support/database';

/**
 * /places against a real, migrated PostgreSQL (for the service area). There is no MapTiler key
 * in tests, so searches use the built-in Uyo places list and never reach the network.
 */
const testUrl = process.env.TEST_DATABASE_URL;
const suite = testUrl ? describe : describe.skip;

suite('places (e2e)', () => {
  let app: NestExpressApplication;
  let token: string;

  /** A token for a made-up user: /places reads no user data, so no account row is needed. */
  const tokenFor = async (userId: string) => {
    const { TokenService } =
      await import('../src/modules/auth/token.service.js');
    return app.get(TokenService).signAccessToken({
      id: userId,
      role: 'CUSTOMER',
      sessionId: randomUUID(),
    });
  };
  const get = (path: string, query: object, as = token) =>
    request(app.getHttpServer())
      .get(`/api/v1/places/${path}`)
      .query(query)
      .auth(as, { type: 'bearer' });

  beforeAll(async () => {
    await migrateTestDatabase(testUrl!);
    initializeTransactionalContext();
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    token = await tokenFor(randomUUID());
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  it('needs a signed-in user', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/places/autocomplete')
      .query({ q: 'ibom' })
      .expect(401);
    expect(response.body.code).toBe('UNAUTHORIZED');
  });

  it('searches places with the query the app sends', async () => {
    const response = await get('autocomplete', {
      q: 'ibom plaza',
      sessionToken: 's_abc123',
      country: 'ng',
    }).expect(200);
    expect(response.body.predictions[0]).toEqual({
      placeId: 'p_ibom_plaza',
      primary: 'Ibom Plaza',
      secondary: 'Uyo',
      address: 'Ibom Plaza, Uyo',
      lat: 5.0377,
      lng: 7.9128,
    });
  });

  it('answers short or empty queries with no predictions', async () => {
    await get('autocomplete', { q: 'i' }).expect(200, { predictions: [] });
    await get('autocomplete', {}).expect(200, { predictions: [] });
  });

  it('rejects a bad country code', async () => {
    const response = await get('autocomplete', {
      q: 'ibom',
      country: 'nga',
    }).expect(422);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });

  it('reverse geocodes a pin, keeping its coordinates', async () => {
    const near = await get('reverse', { lat: 5.0378, lng: 7.9129 }).expect(200);
    expect(near.body).toEqual({
      place: { address: 'Ibom Plaza, Uyo', lat: 5.0378, lng: 7.9129 },
    });

    const far = await get('reverse', { lat: 6.5, lng: 3.4 }).expect(200);
    expect(far.body.place.address).toBe('Pinned location (6.5000, 3.4000)');
  });

  it('validates coordinates', async () => {
    await get('reverse', { lat: 'abc', lng: 7.9 }).expect(422);
    await get('reverse', { lat: 91, lng: 7.9 }).expect(422);
    await get('reverse', { lat: 5.03 }).expect(422);
  });

  it('limits each user to 30 requests a minute', async () => {
    const busy = await tokenFor(randomUUID());
    for (let i = 0; i < 30; i += 1) {
      await get('reverse', { lat: 5.03, lng: 7.91 }, busy).expect(200);
    }
    const limited = await get('reverse', { lat: 5.03, lng: 7.91 }, busy).expect(
      429,
    );
    expect(limited.body.code).toBe('RATE_LIMITED');
    expect(limited.body.details.retryAfterSeconds).toBeGreaterThan(0);
    await get('reverse', { lat: 5.03, lng: 7.91 }).expect(200);
  });
});
