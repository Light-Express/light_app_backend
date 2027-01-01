import { jest } from '@jest/globals';
import { Global, Module } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { initializeTransactionalContext } from 'typeorm-transactional';
import { configureApp } from '../src/app.setup';
import {
  CREDIT_ACCOUNT,
  type CreditAccount,
} from '../src/common/ports/credit-account.port';
import {
  type NotificationMessage,
  NOTIFIER,
  type Notifier,
} from '../src/common/ports/notifier.port';
import { EVENTS, type OrderUnassignedEvent } from '../src/domain';
import { migrateTestDatabase } from './support/database';

/**
 * Riders, dispatch, delivery and the admin routes against a real, migrated PostgreSQL. Light
 * Credit and notifications are faked; orders are paid in full with credit so they start
 * searching at once. Jobs are off: tests run the dispatch round by hand with a chosen clock.
 */
const testUrl = process.env.TEST_DATABASE_URL;
const suite = testUrl ? describe : describe.skip;
// Each test is dozens of round trips to a remote database.
jest.setTimeout(180_000);

const sent = {
  notifications: [] as { userId: string; message: NotificationMessage }[],
  sms: [] as { phone: string; message: string }[],
};
const fakeNotifier: Notifier = {
  notify: (userId, message) => {
    sent.notifications.push({ userId, message });
    return Promise.resolve();
  },
  sendSms: (phone, message) => {
    sent.sms.push({ phone, message });
    return Promise.resolve();
  },
};
const fakeCredit: CreditAccount = {
  balance: () => Promise.resolve(1_000_000),
  hold: () => Promise.resolve(),
  release: () => Promise.resolve(),
  returnToCredit: () => Promise.resolve(),
};

@Global()
@Module({
  providers: [
    { provide: CREDIT_ACCOUNT, useValue: fakeCredit },
    { provide: NOTIFIER, useValue: fakeNotifier },
  ],
  exports: [CREDIT_ACCOUNT, NOTIFIER],
})
class FakePortsModule {}

/** Uyo centre and two drops about 1.1 km and 2.2 km north. */
const pickup = {
  lat: 5.0377,
  lng: 7.9128,
  address: 'Ibom Plaza, Uyo',
  contactName: 'Ada Obi',
  contactPhone: '+2348012345678',
};
const drops = [
  {
    clientId: 'd1',
    lat: 5.0477,
    lng: 7.9128,
    address: 'Ewet Housing, Uyo',
    contactName: 'Chidi Okon',
    contactPhone: '+2348010000001',
  },
  {
    clientId: 'd2',
    lat: 5.0577,
    lng: 7.9128,
    address: 'Itam Market, Uyo',
    contactName: 'Ngozi Eze',
    contactPhone: '+2348010000002',
  },
];
/** km north of the pickup → coordinates. */
const near = (km: number) => ({
  lat: pickup.lat + km / 111.2,
  lng: pickup.lng,
});
const photo = Buffer.from('fake-jpeg-bytes');

interface Stop {
  id: string;
  type: 'PICKUP' | 'DROPOFF';
  sequence: number;
  status: string;
  deliveryOtp?: string;
}

suite('riders and dispatch (e2e, real database)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  let emitter: EventEmitter2;
  let admin: { id: string; token: string };

  const http = () => request(app.getHttpServer());
  const post = (token: string, path: string, body: object = {}) =>
    http().post(`/api/v1${path}`).auth(token, { type: 'bearer' }).send(body);
  const get = (token: string, path: string) =>
    http().get(`/api/v1${path}`).auth(token, { type: 'bearer' });
  const patch = (token: string, path: string, body: object) =>
    http().patch(`/api/v1${path}`).auth(token, { type: 'bearer' }).send(body);

  const tokenFor = async (id: string, role: 'CUSTOMER' | 'RIDER' | 'ADMIN') => {
    const { TokenService } =
      await import('../src/modules/auth/token.service.js');
    return app.get(TokenService).signAccessToken({
      id,
      role,
      sessionId: randomUUID(),
    });
  };

  const signedIn = async (
    role: 'CUSTOMER' | 'RIDER' | 'ADMIN' = 'CUSTOMER',
  ) => {
    const { UsersService } =
      await import('../src/modules/users/users.service.js');
    const user = await app.get(UsersService).create({
      fullName: 'Ada Obi',
      email: `riders-${randomUUID()}@example.com`,
      phone: '+2348012345678',
      passwordHash: 'not-used',
    });
    return { id: user.id, token: await tokenFor(user.id, role) };
  };

  /** A rider added by admin, signed in, online at `kmNorth` of the pickup. */
  const onlineRider = async (kmNorth: number, name = 'Emeka Johnson') => {
    const created = await post(admin.token, '/admin/riders', {
      fullName: name,
      email: `rider-${randomUUID()}@example.com`,
      phone: '+2348031234567',
      password: 'Password1!',
      vehicle: 'Honda CG125',
      plateNumber: 'AKS-123-XY',
    }).expect(201);
    const rider = {
      id: created.body.id as string,
      token: await tokenFor(created.body.userId as string, 'RIDER'),
    };
    await post(rider.token, '/rider/status', { status: 'ONLINE' }).expect(200);
    await post(rider.token, '/rider/location', near(kmNorth)).expect(200);
    return rider;
  };

  const placeOrder = async (
    customer: { token: string },
    deliveryType: 'STANDARD' | 'EXPRESS' = 'STANDARD',
  ) => {
    const quote = await post(customer.token, '/orders/quote', {
      deliveryType,
      pickup: { lat: pickup.lat, lng: pickup.lng, address: pickup.address },
      dropoffs: drops.map((drop) => ({
        clientId: drop.clientId,
        lat: drop.lat,
        lng: drop.lng,
        address: drop.address,
      })),
    }).expect(200);
    const created = await post(customer.token, '/orders', {
      quoteId: quote.body.quoteId,
      deliveryType,
      pickup,
      dropoffs: drops,
      package: {
        category: 'Documents',
        size: 'SMALL',
        description: 'Signed contract',
        fragile: false,
      },
      scheduledFor: null,
      payment: { type: 'CREDIT' },
    }).expect(201);
    expect(created.body.order.status).toBe('SEARCHING_RIDER');
    return created.body.order as { id: string; code: string; total: number };
  };

  const until = async <T>(
    check: () => Promise<T | undefined>,
    what: string,
  ): Promise<T> => {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const found = await check();
      if (found !== undefined) return found;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error(`Timed out waiting for ${what}`);
  };

  const offerFor = (rider: { token: string }, orderId: string) =>
    until(async () => {
      const offers = await get(rider.token, '/rider/offers').expect(200);
      return (offers.body as { id: string; orderId: string }[]).find(
        (offer) => offer.orderId === orderId,
      );
    }, `an offer for ${orderId}`);

  const customerOrder = async (customer: { token: string }, orderId: string) =>
    (await get(customer.token, `/orders/${orderId}`).expect(200)).body as {
      status: string;
      stops: Stop[];
      rider: { name: string; phone: string } | null;
      riderLocation: { lat: number } | null;
      etaMinutes?: number;
      events: { label: string }[];
    };

  const riderStatus = async (riderId: string) => {
    const [row] = (await db.query(
      'SELECT status, rating, rating_count FROM riders WHERE id = $1',
      [riderId],
    )) as { status: string; rating: string; rating_count: number }[];
    return row;
  };

  const deliver = (
    rider: { token: string },
    orderId: string,
    stopId: string,
    payload: object,
    withPhoto = true,
  ) => {
    const call = http()
      .post(`/api/v1/rider/orders/${orderId}/stops/${stopId}/deliver`)
      .auth(rider.token, { type: 'bearer' })
      .field('payload', JSON.stringify(payload));
    return withPhoto
      ? call.attach('podPhoto', photo, {
          filename: 'pod.jpg',
          contentType: 'image/jpeg',
        })
      : call;
  };

  /** Assigned to `rider` by admin, at pickup, picked up: drop 1 is EN_ROUTE. */
  const inTransit = async (
    customer: { token: string },
    rider: { id: string; token: string },
  ) => {
    const order = await placeOrder(customer);
    await post(admin.token, `/admin/orders/${order.id}/assign`, {
      riderId: rider.id,
    }).expect(200);
    await post(rider.token, `/rider/orders/${order.id}/arrived-pickup`).expect(
      200,
    );
    await post(rider.token, `/rider/orders/${order.id}/picked-up`).expect(200);
    const stops = (await customerOrder(customer, order.id)).stops;
    return { order, stops: stops.filter((stop) => stop.type === 'DROPOFF') };
  };

  beforeAll(async () => {
    await migrateTestDatabase(testUrl!);
    initializeTransactionalContext();
    const { AppModule } = await import('../src/app.module.js');
    const { SIMULATION_TICK_MS } =
      await import('../src/modules/riders/simulator/simulator.service.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, FakePortsModule],
    })
      .overrideProvider(SIMULATION_TICK_MS)
      .useValue(0)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    emitter = app.get(EventEmitter2);
    admin = await signedIn('ADMIN');

    // Orders earlier test runs left waiting would take this suite's riders.
    await db.query(
      `UPDATE orders SET status = 'CANCELLED', closed_at = now()
        WHERE status IN ('SEARCHING_RIDER', 'UNASSIGNED')
          AND user_id IN (SELECT id FROM users WHERE email LIKE '%@example.com')`,
    );
  }, 120_000);

  beforeEach(async () => {
    // Riders from other tests stay out of the way.
    await db.query(
      `UPDATE order_offers SET status = 'EXPIRED', responded_at = now() WHERE status = 'OFFERED'`,
    );
    await db.query(
      `UPDATE riders SET status = 'OFFLINE'
        WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@example.com' OR email LIKE '%@lightexpress.dev')`,
    );
  });

  afterAll(async () => {
    await app?.close();
  });

  it('is for riders and admins only', async () => {
    const customer = await signedIn();
    await get(customer.token, '/rider/me').expect(403);
    await get(customer.token, '/admin/orders').expect(403);
    await http().get('/api/v1/rider/offers').expect(401);

    const noProfile = await signedIn('RIDER');
    const response = await get(noProfile.token, '/rider/me').expect(403);
    expect(response.body.message).toMatch(/no rider profile/);
  });

  it('lets admin add riders, who start offline', async () => {
    const email = `rider-${randomUUID()}@example.com`;
    const body = {
      fullName: 'Bassey Udo',
      email,
      phone: '+2348031234567',
      password: 'Password1!',
      vehicle: 'Bajaj Boxer',
      plateNumber: 'UYO-456-AB',
    };
    const created = await post(admin.token, '/admin/riders', body).expect(201);
    expect(created.body).toMatchObject({
      name: 'Bassey Udo',
      vehicle: 'Bajaj Boxer',
      plateNumber: 'UYO-456-AB',
      rating: 5,
      ratingCount: 0,
      status: 'OFFLINE',
      location: null,
    });
    const again = await post(admin.token, '/admin/riders', body).expect(409);
    expect(again.body.code).toBe('EMAIL_TAKEN');

    const rider = await tokenFor(created.body.userId as string, 'RIDER');
    expect((await get(rider, '/rider/me').expect(200)).body.id).toBe(
      created.body.id,
    );
    await post(rider, '/rider/status', { status: 'BUSY' }).expect(422);
  });

  it('offers a new order to the nearest online rider, who takes it', async () => {
    const nearest = await onlineRider(0.5, 'Emeka Johnson');
    const further = await onlineRider(2);
    const customer = await signedIn();
    const order = await placeOrder(customer);

    const offer = await offerFor(nearest, order.id);
    expect(
      (await get(further.token, '/rider/offers').expect(200)).body,
    ).toEqual([]);
    expect((await customerOrder(customer, order.id)).status).toBe(
      'SEARCHING_RIDER',
    );

    const accepted = await post(
      nearest.token,
      `/rider/offers/${offer.id}/accept`,
    ).expect(200);
    expect(accepted.body).toMatchObject({
      id: order.id,
      status: 'RIDER_ASSIGNED',
    });
    expect(JSON.stringify(accepted.body)).not.toContain('deliveryOtp');
    expect((await riderStatus(nearest.id)).status).toBe('BUSY');

    const seen = await customerOrder(customer, order.id);
    expect(seen.status).toBe('RIDER_ASSIGNED');
    expect(seen.rider).toMatchObject({
      name: 'Emeka Johnson',
      phone: '+2348031234567',
      vehicle: 'Honda CG125',
      plateNumber: 'AKS-123-XY',
      rating: 5,
    });
    expect(seen.riderLocation).not.toBeNull();
    expect(seen.etaMinutes).toBeGreaterThanOrEqual(1);
    expect(sent.notifications).toContainEqual({
      userId: expect.any(String),
      message: expect.objectContaining({
        title: 'Rider assigned',
        body: 'Emeka is on the way to your pickup.',
      }),
    });

    const twice = await post(
      nearest.token,
      `/rider/offers/${offer.id}/accept`,
    ).expect(409);
    expect(twice.body.code).toBe('OFFER_UNAVAILABLE');
    const busy = await post(nearest.token, '/rider/status', {
      status: 'OFFLINE',
    }).expect(409);
    expect(busy.body.code).toBe('RIDER_BUSY');

    const current = await get(nearest.token, '/rider/orders/current').expect(
      200,
    );
    expect(current.body.order.id).toBe(order.id);
    expect(
      (await get(further.token, '/rider/orders/current').expect(200)).body,
    ).toEqual({
      order: null,
    });
  });

  it('asks the next rider when one declines, and gives the order to only one', async () => {
    const first = await onlineRider(0.5);
    const second = await onlineRider(1);
    const customer = await signedIn();
    const order = await placeOrder(customer);

    const offer = await offerFor(first, order.id);
    await post(first.token, `/rider/offers/${offer.id}/decline`).expect(204);
    const next = await offerFor(second, order.id);

    // The second rider and an admin assigning the first, at the same moment: one wins.
    const results = await Promise.all([
      post(second.token, `/rider/offers/${next.id}/accept`),
      post(admin.token, `/admin/orders/${order.id}/assign`, {
        riderId: first.id,
      }),
    ]);
    const codes = results.map((result) => result.status).sort((a, b) => a - b);
    expect(codes).toEqual([200, 409]);
    const busy = [
      await riderStatus(first.id),
      await riderStatus(second.id),
    ].filter((row) => row.status === 'BUSY');
    expect(busy).toHaveLength(1);
  });

  it('runs a delivery drop by drop, in order, with the recipients’ codes', async () => {
    const rider = await onlineRider(0.3, 'Emeka Johnson');
    const customer = await signedIn();
    const { order, stops } = await inTransit(customer, rider);
    const [first, second] = stops;
    expect(first.status).toBe('EN_ROUTE');
    expect(second.status).toBe('PENDING');

    const location = await post(rider.token, '/rider/location', {
      lat: 5.042,
      lng: 7.9128,
      heading: 0,
      orderId: order.id,
    }).expect(200);
    expect(location.body.etaMinutes).toBeGreaterThanOrEqual(1);
    const watching = await customerOrder(customer, order.id);
    expect(watching.riderLocation).toMatchObject({ lat: 5.042, heading: 0 });
    const elsewhere = await post(rider.token, '/rider/location', {
      lat: 5.042,
      lng: 7.9128,
      orderId: randomUUID(),
    }).expect(409);
    expect(elsewhere.body.code).toBe('NO_ACTIVE_ORDER');

    const skipped = await post(
      rider.token,
      `/rider/orders/${order.id}/stops/${second.id}/arrived`,
    ).expect(409);
    expect(skipped.body.code).toBe('STOP_OUT_OF_ORDER');
    await post(
      rider.token,
      `/rider/orders/${order.id}/stops/${first.id}/arrived`,
    ).expect(200);

    const noPhoto = await deliver(
      rider,
      order.id,
      first.id,
      { otp: '000000' },
      false,
    ).expect(422);
    expect(noPhoto.body.details.fields).toEqual([
      { field: 'podPhoto', message: 'Required' },
    ]);
    const wrong = await deliver(rider, order.id, first.id, {
      otp: first.deliveryOtp === '000000' ? '111111' : '000000',
    }).expect(422);
    expect(wrong.body).toMatchObject({
      code: 'INVALID_DELIVERY_OTP',
      message: 'That code is wrong. 4 tries left.',
    });

    const delivered = await deliver(rider, order.id, first.id, {
      otp: first.deliveryOtp,
      receivedBy: 'Chidi',
    }).expect(200);
    expect(JSON.stringify(delivered.body)).not.toContain('deliveryOtp');
    const afterFirst = delivered.body.stops as {
      id: string;
      status: string;
      receivedBy?: string;
    }[];
    expect(afterFirst.find((stop) => stop.id === first.id)).toMatchObject({
      status: 'DELIVERED',
      receivedBy: 'Chidi',
    });
    expect(afterFirst.find((stop) => stop.id === second.id)?.status).toBe(
      'EN_ROUTE',
    );

    await post(
      rider.token,
      `/rider/orders/${order.id}/stops/${second.id}/arrived`,
    ).expect(200);
    const done = await deliver(rider, order.id, second.id, {
      otp: second.deliveryOtp,
    }).expect(200);
    expect(done.body.status).toBe('COMPLETED');

    const finished = await customerOrder(customer, order.id);
    expect(finished.status).toBe('COMPLETED');
    expect(finished.events.map((event) => event.label)).toEqual(
      expect.arrayContaining([
        'Rider assigned',
        'Rider arrived at pickup',
        'Package picked up',
        'Heading to drop 1',
        'Rider arrived at drop 1',
        'Drop 1 delivered',
        'Heading to drop 2',
        'Drop 2 delivered',
        'All drops delivered',
      ]),
    );
    // After the delivery the customer still sees who it was, not their phone or location.
    expect(finished.rider).toMatchObject({ name: 'Emeka Johnson', phone: '' });
    expect(finished.riderLocation).toBeNull();
    expect((await riderStatus(rider.id)).status).toBe('ONLINE');
    expect(
      (await get(rider.token, '/rider/orders/current').expect(200)).body.order,
    ).toBeNull();

    await post(customer.token, `/orders/${order.id}/rating`, {
      stars: 4,
    }).expect(200);
    await until(async () => {
      const row = await riderStatus(rider.id);
      return row.rating_count === 1 ? row : undefined;
    }, 'the rating');
    expect(Number((await riderStatus(rider.id)).rating)).toBe(4);
  });

  it('locks a drop after 5 wrong codes, and a failed drop ends the order partly done', async () => {
    const rider = await onlineRider(0.3);
    const customer = await signedIn();
    const { order, stops } = await inTransit(customer, rider);
    const [first, second] = stops;
    await post(
      rider.token,
      `/rider/orders/${order.id}/stops/${first.id}/arrived`,
    ).expect(200);

    const wrongCode = first.deliveryOtp === '999999' ? '888888' : '999999';
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      await deliver(rider, order.id, first.id, { otp: wrongCode }).expect(422);
    }
    const locked = await deliver(rider, order.id, first.id, {
      otp: wrongCode,
    }).expect(429);
    expect(locked.body.code).toBe('OTP_LOCKED');
    await deliver(rider, order.id, first.id, { otp: first.deliveryOtp }).expect(
      429,
    );
    const current = await get(rider.token, '/rider/orders/current').expect(200);
    expect(
      current.body.order.stops.find((stop: Stop) => stop.id === first.id)
        .otpLocked,
    ).toBe(true);

    await post(
      admin.token,
      `/admin/orders/${order.id}/stops/${first.id}/unlock-code`,
    ).expect(204);
    await deliver(rider, order.id, first.id, { otp: first.deliveryOtp }).expect(
      200,
    );

    await post(
      rider.token,
      `/rider/orders/${order.id}/stops/${second.id}/fail`,
      {
        reason: 'Recipient not reachable',
      },
    ).expect(200);
    const partial = await customerOrder(customer, order.id);
    expect(partial.status).toBe('PARTIALLY_COMPLETED');
    expect(partial.stops.find((stop) => stop.id === second.id)).toMatchObject({
      status: 'FAILED',
      failReason: 'Recipient not reachable',
    });

    const returned = await post(
      rider.token,
      `/rider/orders/${order.id}/stops/${second.id}/return`,
    ).expect(200);
    expect(
      returned.body.stops.find((stop: Stop) => stop.id === second.id).status,
    ).toBe('RETURNED');
    expect((await riderStatus(rider.id)).status).toBe('ONLINE');
  });

  it('marks an order nobody took UNASSIGNED after 10 minutes, for an admin to assign', async () => {
    const { DispatchService } =
      await import('../src/modules/riders/dispatch/dispatch.service.js');
    const customer = await signedIn();
    const order = await placeOrder(customer);
    const alerts: OrderUnassignedEvent[] = [];
    const onUnassigned = (event: OrderUnassignedEvent) => alerts.push(event);
    emitter.on(EVENTS.orderUnassigned, onUnassigned);

    await app
      .get(DispatchService)
      .runRound(new Date(Date.now() + 9 * 60 * 1000));
    expect((await customerOrder(customer, order.id)).status).toBe(
      'SEARCHING_RIDER',
    );
    await app
      .get(DispatchService)
      .runRound(new Date(Date.now() + 11 * 60 * 1000));
    const waiting = await customerOrder(customer, order.id);
    expect(waiting.status).toBe('UNASSIGNED');
    expect(waiting.events.at(-1)?.label).toBe(
      'Waiting for a rider to be assigned',
    );
    await until(
      async () =>
        alerts.some((alert) => alert.orderId === order.id) ? true : undefined,
      'the alert',
    );
    emitter.off(EVENTS.orderUnassigned, onUnassigned);

    const list = await get(
      admin.token,
      '/admin/orders?status=UNASSIGNED',
    ).expect(200);
    expect(
      list.body.items.map((item: { order: { id: string } }) => item.order.id),
    ).toContain(order.id);

    const offline = await onlineRider(1);
    await post(offline.token, '/rider/status', { status: 'OFFLINE' }).expect(
      200,
    );
    const assigned = await post(
      admin.token,
      `/admin/orders/${order.id}/assign`,
      {
        riderId: offline.id,
      },
    ).expect(200);
    expect(assigned.body).toMatchObject({
      order: { id: order.id, status: 'RIDER_ASSIGNED' },
      riderId: offline.id,
      customer: { fullName: 'Ada Obi' },
    });
    expect((await riderStatus(offline.id)).status).toBe('BUSY');
  });

  it('lets support fix a drop before the rider gets there, and cancel even in transit', async () => {
    const rider = await onlineRider(0.3);
    const customer = await signedIn();
    const { order, stops } = await inTransit(customer, rider);
    const [first, second] = stops;

    const edited = await patch(
      admin.token,
      `/admin/orders/${order.id}/stops/${second.id}`,
      {
        contactPhone: '+2348099999999',
        notes: 'Call on arrival',
      },
    ).expect(200);
    const changed = edited.body.order.stops.find(
      (stop: Stop) => stop.id === second.id,
    );
    expect(changed).toMatchObject({
      contactPhone: '+2348099999999',
      notes: 'Call on arrival',
    });
    await until(
      async () =>
        sent.sms.some(
          (sms) =>
            sms.phone === '+2348099999999' &&
            sms.message.includes(second.deliveryOtp!),
        )
          ? true
          : undefined,
      'the code SMS to the new number',
    );
    const outside = await patch(
      admin.token,
      `/admin/orders/${order.id}/stops/${second.id}`,
      {
        place: { lat: 6.5, lng: 3.4, address: 'Lagos' },
      },
    ).expect(422);
    expect(outside.body.code).toBe('OUT_OF_SERVICE_AREA');

    await post(
      rider.token,
      `/rider/orders/${order.id}/stops/${first.id}/arrived`,
    ).expect(200);
    const reached = await patch(
      admin.token,
      `/admin/orders/${order.id}/stops/${first.id}`,
      {
        notes: 'Too late',
      },
    ).expect(409);
    expect(reached.body.code).toBe('CONFLICT');

    const cancelled = await post(
      admin.token,
      `/admin/orders/${order.id}/cancel`,
      {
        reason: 'Customer called to cancel',
        fee: 300,
      },
    ).expect(200);
    expect(cancelled.body.order).toMatchObject({
      status: 'CANCELLED',
      cancelReason: 'Customer called to cancel',
      creditReturned: order.total - 300,
    });
    await until(
      async () =>
        (await riderStatus(rider.id)).status === 'ONLINE' ? true : undefined,
      'the rider to be free',
    );
  });

  it('plays a simulated rider through an order (development only)', async () => {
    const customer = await signedIn();
    const order = await placeOrder(customer);
    const other = await signedIn();
    await post(other.token, `/dev/orders/${order.id}/simulate`).expect(404);

    const started = await post(
      customer.token,
      `/dev/orders/${order.id}/simulate`,
    ).expect(202);
    expect(started.body.riderId).toEqual(expect.any(String));
    const done = await until(async () => {
      const seen = await customerOrder(customer, order.id);
      return seen.status === 'COMPLETED' ? seen : undefined;
    }, 'the simulated delivery');
    expect(
      done.stops
        .filter((stop) => stop.type === 'DROPOFF')
        .map((stop) => stop.status),
    ).toEqual(['DELIVERED', 'DELIVERED']);
    await post(customer.token, `/dev/orders/${order.id}/simulate`).expect(409);
  });
});
