import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { initializeTransactionalContext } from 'typeorm-transactional';
import { configureApp } from '../src/app.setup';
import { migrateTestDatabase } from './support/database';

/** POST /promos/validate against a real, migrated PostgreSQL. Removes its own promos. */
const testUrl = process.env.TEST_DATABASE_URL;
const suite = testUrl ? describe : describe.skip;

suite('promo codes (e2e, real database)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  let userId: string;
  let token: string;
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const code = (name: string) => `T${suffix}${name}`;
  const promoIds: string[] = [];

  const http = () => request(app.getHttpServer());
  const validate = (body: object) =>
    http()
      .post('/api/v1/promos/validate')
      .auth(token, { type: 'bearer' })
      .send(body);

  const insertPromo = async (values: Record<string, unknown>) => {
    const [row] = (await db.query(
      `INSERT INTO promos (code, type, value, min_subtotal, starts_at, expires_at, max_redemptions, per_user_limit, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        values.code,
        values.type ?? 'PERCENT',
        values.value ?? 10,
        values.minSubtotal ?? null,
        values.startsAt ?? null,
        values.expiresAt ?? null,
        values.maxRedemptions ?? null,
        values.perUserLimit ?? 1,
        values.isActive ?? true,
      ],
    )) as { id: string }[];
    promoIds.push(row.id);
    return row.id;
  };

  const redeem = (promoId: string, byUserId: string) =>
    db.query(
      `INSERT INTO promo_redemptions (promo_id, user_id, order_id, discount) VALUES ($1, $2, $3, 100)`,
      [promoId, byUserId, randomUUID()],
    );

  const newUser = async () => {
    const { UsersService } =
      await import('../src/modules/users/users.service.js');
    return app.get(UsersService).create({
      fullName: 'Promo Tester',
      email: `promo-${randomUUID()}@example.com`,
      phone: '+2348012345678',
      passwordHash: 'not-used',
    });
  };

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
    db = app.get(DataSource);

    const { TokenService } =
      await import('../src/modules/auth/token.service.js');
    const user = await newUser();
    userId = user.id;
    token = await app.get(TokenService).signAccessToken({
      id: user.id,
      role: 'CUSTOMER',
      sessionId: randomUUID(),
    });
  }, 60_000);

  afterAll(async () => {
    if (db && promoIds.length > 0) {
      await db.query(`DELETE FROM promo_redemptions WHERE promo_id = ANY($1)`, [
        promoIds,
      ]);
      await db.query(`DELETE FROM promos WHERE id = ANY($1)`, [promoIds]);
    }
    await app?.close();
  });

  it('needs a signed-in user', async () => {
    await http()
      .post('/api/v1/promos/validate')
      .send({ code: 'LIGHT10', subtotal: 2100 })
      .expect(401);
  });

  it('accepts the seeded codes, in any case and with spaces', async () => {
    const percent = await validate({
      code: ' light10 ',
      subtotal: 2100,
    }).expect(200);
    expect(percent.body).toEqual({ valid: true, description: '10% off' });

    const flat = await validate({ code: 'WELCOME500', subtotal: 2100 }).expect(
      200,
    );
    expect(flat.body).toEqual({ valid: true, description: '₦500 off' });
  });

  it('rejects unknown, empty and inactive codes as not valid', async () => {
    await insertPromo({ code: code('OFF'), isActive: false });
    for (const tried of ['NOPE', '', code('OFF')]) {
      const response = await validate({ code: tried, subtotal: 2100 }).expect(
        200,
      );
      expect(response.body).toEqual({
        valid: false,
        reason: 'That code is not valid.',
      });
    }
  });

  it('rejects expired and not-yet-started codes as expired', async () => {
    await insertPromo({
      code: code('LATER'),
      startsAt: new Date(Date.now() + 86_400_000),
    });
    for (const tried of ['OLDCODE', code('LATER')]) {
      const response = await validate({ code: tried, subtotal: 2100 }).expect(
        200,
      );
      expect(response.body).toEqual({
        valid: false,
        reason: 'That code has expired.',
      });
    }
  });

  it('asks for the minimum spend', async () => {
    const response = await validate({
      code: 'WELCOME500',
      subtotal: 1500,
    }).expect(200);
    expect(response.body).toEqual({
      valid: false,
      reason: 'Spend at least ₦2,000 to use this code.',
    });
  });

  it('rejects a code the user has used up, or everyone has', async () => {
    const mine = await insertPromo({ code: code('ONCE') });
    await redeem(mine, userId);

    const other = await newUser();
    const capped = await insertPromo({
      code: code('CAP'),
      maxRedemptions: 1,
      perUserLimit: 5,
    });
    await redeem(capped, other.id);

    for (const tried of [code('ONCE'), code('CAP')]) {
      const response = await validate({ code: tried, subtotal: 2100 }).expect(
        200,
      );
      expect(response.body).toEqual({
        valid: false,
        reason: 'You have already used this code.',
      });
    }
  });

  it('allows more uses when the per-user limit is higher', async () => {
    const twice = await insertPromo({ code: code('TWICE'), perUserLimit: 2 });
    await redeem(twice, userId);
    const response = await validate({
      code: code('TWICE'),
      subtotal: 2100,
    }).expect(200);
    expect(response.body.valid).toBe(true);
  });

  it('gives orders the discount and the promo id', async () => {
    const { PromosService } =
      await import('../src/modules/promos/promos.service.js');
    const promos = app.get(PromosService);
    expect(await promos.applyPromo('light10', 2100, userId)).toEqual({
      discount: 210,
      promoId: expect.any(String),
    });
    expect(await promos.applyPromo('WELCOME500', 1500, userId)).toEqual({
      discount: 0,
    });
  });

  it('validates the body', async () => {
    const response = await validate({ code: 'LIGHT10', subtotal: -1 }).expect(
      422,
    );
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(
      response.body.details.fields.map((f: { field: string }) => f.field),
    ).toEqual(['subtotal']);

    await validate({ subtotal: 2100 }).expect(422);
    await validate({ code: 'LIGHT10', subtotal: 21.5 }).expect(422);
    await validate({ code: 'X'.repeat(41), subtotal: 2100 }).expect(422);
  });
});
