import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { initializeTransactionalContext } from 'typeorm-transactional';
import { configureApp } from '../src/app.setup';
import { CacheService } from '../src/common/cache/cache.service';
import { migrateTestDatabase } from './support/database';

/** GET /app/config, /content/faqs and /content/legal against a real, migrated PostgreSQL. */
const testUrl = process.env.TEST_DATABASE_URL;
const suite = testUrl ? describe : describe.skip;

suite('app config and content (e2e, real database)', () => {
  let app: NestExpressApplication;
  const get = (path: string) =>
    request(app.getHttpServer()).get(`/api/v1${path}`);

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
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  it('serves the app config to guests, cacheable', async () => {
    const response = await get('/app/config').expect(200);
    expect(response.headers['cache-control']).toBe('public, max-age=60');
    expect(response.body).toMatchObject({
      minAppVersion: expect.stringMatching(/^\d+\.\d+\.\d+$/),
      storeUrl: expect.any(String),
      featureFlags: {
        payOnDelivery: expect.any(Boolean),
        promoBanner: expect.any(Boolean),
        subscriptions: expect.any(Boolean),
      },
      serviceArea: {
        name: 'Uyo',
        center: { lat: expect.any(Number), lng: expect.any(Number) },
        radiusKm: expect.any(Number),
      },
      operatingHours: {
        start: expect.stringMatching(/^\d{2}:\d{2}$/),
        end: expect.stringMatching(/^\d{2}:\d{2}$/),
      },
      support: {
        phone: expect.any(String),
        whatsapp: expect.any(String),
        email: expect.any(String),
      },
    });
  });

  it('caches the settings in Redis when Upstash is configured', async () => {
    const cache = app.get(CacheService);
    if (!cache.enabled) return;
    await cache.delete('app-settings');
    await get('/app/config').expect(200);
    expect(await cache.get('app-settings')).toMatchObject({
      serviceArea: { name: 'Uyo' },
    });
  });

  it('serves the FAQs as a bare array of { id, question, answer }', async () => {
    const response = await get('/content/faqs').expect(200);
    expect(response.headers['cache-control']).toBe('public, max-age=60');
    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.length).toBeGreaterThan(0);
    for (const faq of response.body) {
      expect(faq).toEqual({
        id: expect.any(String),
        question: expect.any(String),
        answer: expect.any(String),
      });
    }
    expect(response.body[0].question).toBe('How much does a delivery cost?');
  });

  it('serves the legal documents', async () => {
    const response = await get('/content/legal').expect(200);
    expect(response.headers['cache-control']).toBe('public, max-age=60');
    expect(response.body.terms).toMatch(/^# Terms of Service/);
    expect(response.body.privacy).toMatch(/^# Privacy Policy/);
  });
});
