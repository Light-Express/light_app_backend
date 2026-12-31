import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { initializeTransactionalContext } from 'typeorm-transactional';
import { configureApp } from '../src/app.setup';
import { migrateTestDatabase } from './support/database';

/** /me/addresses against a real, migrated PostgreSQL. Leaves test users behind (@example.com). */
const testUrl = process.env.TEST_DATABASE_URL;
const suite = testUrl ? describe : describe.skip;

const home = {
  label: 'Home',
  address: 'Ewet Housing Estate, Uyo',
  lat: 5.0291,
  lng: 7.9302,
  placeId: 'p_ewet',
};

suite('saved addresses (e2e, real database)', () => {
  let app: NestExpressApplication;
  let ada: string;
  let bola: string;

  const http = () => request(app.getHttpServer());
  const list = (token: string) =>
    http().get('/api/v1/me/addresses').auth(token, { type: 'bearer' });
  const create = (token: string, body: object) =>
    http()
      .post('/api/v1/me/addresses')
      .auth(token, { type: 'bearer' })
      .send(body);
  const update = (token: string, id: string, body: object) =>
    http()
      .patch(`/api/v1/me/addresses/${id}`)
      .auth(token, { type: 'bearer' })
      .send(body);
  const remove = (token: string, id: string) =>
    http().delete(`/api/v1/me/addresses/${id}`).auth(token, { type: 'bearer' });

  /** A verified user and an access token for them, without going through the email flow. */
  const signedInUser = async (): Promise<string> => {
    const { UsersService } =
      await import('../src/modules/users/users.service.js');
    const { TokenService } =
      await import('../src/modules/auth/token.service.js');
    const user = await app.get(UsersService).create({
      fullName: 'Address Tester',
      email: `addr-${randomUUID()}@example.com`,
      phone: '+2348012345678',
      passwordHash: 'not-used',
    });
    return app.get(TokenService).signAccessToken({
      id: user.id,
      role: 'CUSTOMER',
      sessionId: randomUUID(),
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
    ada = await signedInUser();
    bola = await signedInUser();
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  it('needs a signed-in user', async () => {
    const response = await http().get('/api/v1/me/addresses').expect(401);
    expect(response.body.code).toBe('UNAUTHORIZED');
  });

  it('creates, lists, edits and deletes an address', async () => {
    await list(ada).expect(200, []);

    const created = await create(ada, {
      ...home,
      customLabel: 'ignored: not Other',
      notes: '  Blue gate  ',
    }).expect(201);
    expect(created.body).toEqual({
      id: expect.any(String),
      label: 'Home',
      notes: 'Blue gate',
      address: home.address,
      lat: home.lat,
      lng: home.lng,
      placeId: 'p_ewet',
    });
    const id = created.body.id as string;

    const work = await create(ada, {
      label: 'Work',
      address: 'Ibom Plaza, Uyo',
      lat: 5.0377,
      lng: 7.9128,
    }).expect(201);
    expect(work.body).not.toHaveProperty('notes');
    expect(work.body).not.toHaveProperty('placeId');

    const listed = await list(ada).expect(200);
    expect(listed.body.map((a: { id: string }) => a.id)).toEqual([
      id,
      work.body.id,
    ]);

    const renamed = await update(ada, id, {
      label: 'Other',
      customLabel: "Mum's house",
      notes: null,
    }).expect(200);
    expect(renamed.body).toMatchObject({
      label: 'Other',
      customLabel: "Mum's house",
    });
    expect(renamed.body).not.toHaveProperty('notes');

    const moved = await update(ada, id, {
      address: 'Shelter Afrique, Uyo',
      lat: 5.0412,
      lng: 7.9405,
    }).expect(200);
    expect(moved.body).toMatchObject({
      address: 'Shelter Afrique, Uyo',
      lat: 5.0412,
    });
    expect(moved.body).not.toHaveProperty('placeId');

    const half = await update(ada, id, { lat: 5.05 }).expect(422);
    expect(half.body.code).toBe('VALIDATION_ERROR');

    const backHome = await update(ada, id, { label: 'Home' }).expect(200);
    expect(backHome.body).not.toHaveProperty('customLabel');

    await remove(ada, id).expect(204);
    await remove(ada, id).expect(204);
    await update(ada, id, { notes: 'gone' }).expect(404);
    const remaining = await list(ada).expect(200);
    expect(remaining.body).toHaveLength(1);
  });

  it("hides one user's addresses from another", async () => {
    const mine = await create(ada, home).expect(201);
    const id = mine.body.id as string;

    await list(bola).expect(200, []);
    const response = await update(bola, id, { notes: 'mine now' }).expect(404);
    expect(response.body.code).toBe('NOT_FOUND');
    await remove(bola, id).expect(204);
    await update(ada, id, {}).expect(200);
    await update(ada, 'not-a-uuid', {}).expect(404);
  });

  it('caps saved addresses at 20 per user', async () => {
    const token = await signedInUser();
    // Concurrent creates must still stop at the cap.
    const responses = await Promise.all(
      Array.from({ length: 22 }, () => create(token, home)),
    );
    const statuses = responses.map((response) => response.status);
    expect(statuses.filter((status) => status === 201)).toHaveLength(20);
    const refused = responses.filter((response) => response.status === 409);
    expect(refused).toHaveLength(2);
    expect(refused[0].body.code).toBe('TOO_MANY_ADDRESSES');
    await list(token)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toHaveLength(20);
      });
  });
});
