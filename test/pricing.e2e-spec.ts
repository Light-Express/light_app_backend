import { Global, Module } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { initializeTransactionalContext } from 'typeorm-transactional';
import { configureApp } from '../src/app.setup';
import {
  LIVE_PLAN_PROVIDER,
  type LivePlan,
  type LivePlanProvider,
} from '../src/common/ports/live-plan.port';
import { migrateTestDatabase } from './support/database';

/** GET /pricing/config against a real, migrated PostgreSQL. */
const testUrl = process.env.TEST_DATABASE_URL;
const suite = testUrl ? describe : describe.skip;

/** Stands in for subscriptions until that module exists: one user is on Basic. */
const subscribers = new Map<string, LivePlan>();
const fakePlans: LivePlanProvider = {
  livePlan: (userId) => Promise.resolve(subscribers.get(userId) ?? null),
};

@Global()
@Module({
  providers: [{ provide: LIVE_PLAN_PROVIDER, useValue: fakePlans }],
  exports: [LIVE_PLAN_PROVIDER],
})
class FakePlansModule {}

suite('pricing config (e2e, real database)', () => {
  let app: NestExpressApplication;

  const http = () => request(app.getHttpServer());

  const signedInUser = async () => {
    const { UsersService } =
      await import('../src/modules/users/users.service.js');
    const { TokenService } =
      await import('../src/modules/auth/token.service.js');
    const user = await app.get(UsersService).create({
      fullName: 'Pricing Tester',
      email: `pricing-${randomUUID()}@example.com`,
      phone: '+2348012345678',
      passwordHash: 'not-used',
    });
    const token = await app.get(TokenService).signAccessToken({
      id: user.id,
      role: 'CUSTOMER',
      sessionId: randomUUID(),
    });
    return { id: user.id, token };
  };

  beforeAll(async () => {
    await migrateTestDatabase(testUrl!);
    initializeTransactionalContext();
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, FakePlansModule],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  const LAUNCH_PRICES = {
    currency: 'NGN',
    maxDrops: 10,
    cancellationFee: 300,
    standard: {
      deliveryType: 'STANDARD',
      firstDropPrice: 1500,
      additionalDropIncrement: 300,
      etaPromise: 'Within 3 hours',
    },
    express: {
      deliveryType: 'EXPRESS',
      firstDropPrice: 2500,
      additionalDropIncrement: 350,
      etaPromise: 'Within 60 minutes',
    },
  };

  it('gives guests the seeded prices', async () => {
    const response = await http().get('/api/v1/pricing/config').expect(200);
    expect(response.body).toEqual(LAUNCH_PRICES);
  });

  it('gives a signed-in user without a plan the same prices', async () => {
    const { token } = await signedInUser();
    const response = await http()
      .get('/api/v1/pricing/config')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(response.body).toEqual(LAUNCH_PRICES);
  });

  it("gives a subscriber their plan's Standard rates", async () => {
    const { id, token } = await signedInUser();
    subscribers.set(id, {
      code: 'BASIC',
      name: 'Light Basic',
      baseCharge: 1400,
      extraStopCharge: 280,
    });
    const response = await http()
      .get('/api/v1/pricing/config')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(response.body.appliedPlan).toEqual({
      code: 'BASIC',
      name: 'Light Basic',
    });
    expect(response.body.standard).toEqual({
      deliveryType: 'STANDARD',
      firstDropPrice: 1400,
      additionalDropIncrement: 280,
      etaPromise: 'Within 3 hours',
    });
    expect(response.body.express).toEqual(LAUNCH_PRICES.express);
  });

  it('rejects a bad token rather than pricing as a guest, so the app refreshes', async () => {
    await http()
      .get('/api/v1/pricing/config')
      .auth('not-a-token', { type: 'bearer' })
      .expect(401);
  });
});
