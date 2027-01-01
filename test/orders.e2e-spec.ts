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
import {
  type OrderPaymentRequest,
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../src/common/ports/payment-gateway.port';
import {
  EVENTS,
  type PaymentRefundedEvent,
  type PaymentSucceededEvent,
} from '../src/domain';
import { migrateTestDatabase } from './support/database';

/**
 * /orders against a real, migrated PostgreSQL. Fakes stand in for the payment, Light Credit
 * and notification ports, so these tests check orders alone (payments.e2e-spec covers the real
 * payments module). Leaves test users and orders behind.
 */
const testUrl = process.env.TEST_DATABASE_URL;
const suite = testUrl ? describe : describe.skip;

// ───────────────────────────── Fakes for the ports ─────────────────────────────

const payments = {
  started: [] as OrderPaymentRequest[],
  refunds: [] as { orderId: string; amount: number }[],
};
const fakePayments: PaymentGateway = {
  initiate: (input) => {
    payments.started.push(input);
    return Promise.resolve({
      checkout: {
        reference: `LX_${randomUUID()}`,
        amount: input.amount,
        publicKey: 'pk_test_fake',
        accessCode: 'ac_fake',
      },
      methodLabel: input.cardId ? 'Visa •••• 4242' : 'Paystack',
    });
  },
  refund: (orderId, amount) => {
    payments.refunds.push({ orderId, amount });
    return Promise.resolve();
  },
};

const credit = {
  balances: new Map<string, number>(),
  holds: new Map<string, number>(),
  releases: [] as { orderId: string; fee: number }[],
  returns: [] as { orderId: string; amount: number }[],
};
const fakeCredit: CreditAccount = {
  balance: (userId) => Promise.resolve(credit.balances.get(userId) ?? null),
  hold: (userId, order, amount) => {
    credit.balances.set(userId, (credit.balances.get(userId) ?? 0) - amount);
    credit.holds.set(order.id, amount);
    return Promise.resolve();
  },
  release: (_userId, orderId, fee) => {
    credit.releases.push({ orderId, fee });
    return Promise.resolve();
  },
  returnToCredit: (_userId, order, amount) => {
    credit.returns.push({ orderId: order.id, amount });
    return Promise.resolve();
  },
};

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

@Global()
@Module({
  providers: [
    { provide: CREDIT_ACCOUNT, useValue: fakeCredit },
    { provide: NOTIFIER, useValue: fakeNotifier },
  ],
  exports: [CREDIT_ACCOUNT, NOTIFIER],
})
class FakePortsModule {}

// ───────────────────────────── Fixtures ─────────────────────────────

/** Uyo centre and three drops at about 1.1 km, 2.2 km and 0.6 km. */
const pickup = { lat: 5.0377, lng: 7.9128, address: 'Ibom Plaza, Uyo' };
const drops = [
  { clientId: 'd1', lat: 5.0477, lng: 7.9128, address: 'Ewet Housing, Uyo' },
  { clientId: 'd2', lat: 5.0577, lng: 7.9128, address: 'Itam Market, Uyo' },
  { clientId: 'd3', lat: 5.0427, lng: 7.9128, address: 'Udo Udoma Ave, Uyo' },
];
const quoteBody = (extra: object = {}) =>
  Object.assign({ deliveryType: 'STANDARD', pickup, dropoffs: drops }, extra);

const orderBody = (quoteId: string, payment: object, extra: object = {}) =>
  Object.assign(
    {
      quoteId,
      deliveryType: 'STANDARD',
      pickup: Object.assign({}, pickup, {
        placeId: 'p_ibom_plaza',
        contactName: 'Ada Obi',
        contactPhone: '+2348012345678',
      }),
      dropoffs: drops.map((drop, index) => ({
        clientId: drop.clientId,
        address: drop.address,
        lat: drop.lat,
        lng: drop.lng,
        contactName: `Recipient ${index + 1}`,
        contactPhone: `+23480${index + 1}0000000`.slice(0, 14),
        notes: index === 0 ? 'Blue gate' : undefined,
      })),
      package: {
        category: 'Documents',
        size: 'SMALL',
        description: 'Signed contract',
        fragile: false,
      },
      scheduledFor: null,
      payment,
    },
    extra,
  );

suite('orders (e2e, real database)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  let emitter: EventEmitter2;

  const http = () => request(app.getHttpServer());
  const post = (token: string, path: string, body: object) =>
    http().post(`/api/v1${path}`).auth(token, { type: 'bearer' }).send(body);
  const get = (token: string, path: string) =>
    http().get(`/api/v1${path}`).auth(token, { type: 'bearer' });

  const signedIn = async (role: 'CUSTOMER' | 'RIDER' = 'CUSTOMER') => {
    const { UsersService } =
      await import('../src/modules/users/users.service.js');
    const { TokenService } =
      await import('../src/modules/auth/token.service.js');
    const { SecurityService } =
      await import('../src/common/security/security.service.js');
    const user = await app.get(UsersService).create({
      fullName: 'Order Tester',
      email: `orders-${randomUUID()}@example.com`,
      phone: '+2348012345678',
      passwordHash: await app.get(SecurityService).hash('Password1!'),
    });
    const token = await app.get(TokenService).signAccessToken({
      id: user.id,
      role,
      sessionId: randomUUID(),
    });
    return { id: user.id, token };
  };

  const quote = async (token: string, extra: object = {}) => {
    const response = await post(
      token,
      '/orders/quote',
      quoteBody(extra),
    ).expect(200);
    return response.body as { quoteId: string; total: number };
  };

  const placeOrder = async (
    token: string,
    payment: object = { type: 'PAYSTACK' },
    extra: { quote?: object; order?: object } = {},
  ) => {
    const { quoteId } = await quote(token, extra.quote);
    const response = await post(
      token,
      '/orders',
      orderBody(quoteId, payment, extra.order),
    ).expect(201);
    return response.body as {
      order: { id: string; total: number; status: string };
      payment: { amount: number; reference: string } | null;
      credit?: { applied: number; remainder: number };
    };
  };

  const paid = async (userId: string, orderId: string, amount: number) => {
    const event: PaymentSucceededEvent = {
      reference: `LX_${randomUUID()}`,
      kind: 'DELIVERY',
      userId,
      orderId,
      amount,
    };
    await emitter.emitAsync(EVENTS.paymentSucceeded, event);
  };

  /** Listeners run after the HTTP response; wait for the order to reach a state. */
  const waitForStatus = async (
    token: string,
    orderId: string,
    status: string,
  ) => {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const response = await get(token, `/orders/${orderId}`).expect(200);
      if (response.body.status === status) return response.body;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error(`Order ${orderId} never reached ${status}`);
  };

  const setOrder = (orderId: string, sql: string, params: unknown[] = []) =>
    db.query(`UPDATE orders SET ${sql} WHERE id = $1`, [orderId, ...params]);

  beforeAll(async () => {
    await migrateTestDatabase(testUrl!);
    initializeTransactionalContext();
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, FakePortsModule],
    })
      .overrideProvider(PAYMENT_GATEWAY)
      .useValue(fakePayments)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    emitter = app.get(EventEmitter2);
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  it('is for signed-in customers only', async () => {
    await http().post('/api/v1/orders/quote').send(quoteBody()).expect(401);
    const rider = await signedIn('RIDER');
    await post(rider.token, '/orders/quote', quoteBody()).expect(403);
  });

  describe('quote', () => {
    it('sorts drops nearest first and prices them by position', async () => {
      const { token } = await signedIn();
      const response = await post(token, '/orders/quote', quoteBody()).expect(
        200,
      );
      expect(response.body).toMatchObject({
        deliveryType: 'STANDARD',
        subtotal: 2600,
        discount: 0,
        total: 2600,
        currency: 'NGN',
        etaMinutes: 150,
      });
      expect(response.body.planApplied).toBeUndefined();
      expect(
        response.body.stops.map((stop: { clientId: string; price: number }) => [
          stop.clientId,
          stop.price,
        ]),
      ).toEqual([
        ['d3', 2000],
        ['d1', 300],
        ['d2', 300],
      ]);
      expect(new Date(response.body.expiresAt).getTime()).toBeGreaterThan(
        Date.now(),
      );
    });

    it('applies a promo, and ignores one that does not apply', async () => {
      const { token } = await signedIn();
      const good = await post(
        token,
        '/orders/quote',
        quoteBody({ promoCode: 'light10' }),
      );
      expect(good.body).toMatchObject({
        subtotal: 2600,
        discount: 260,
        total: 2340,
      });
      const bad = await post(
        token,
        '/orders/quote',
        quoteBody({ promoCode: 'NOPE' }),
      );
      expect(bad.body).toMatchObject({ discount: 0, total: 2600 });
    });

    it('prices Express', async () => {
      const { token } = await signedIn();
      const response = await post(
        token,
        '/orders/quote',
        quoteBody({ deliveryType: 'EXPRESS' }),
      ).expect(200);
      expect(response.body).toMatchObject({ total: 4500, etaMinutes: 45 });
    });

    it('refuses trips it cannot price', async () => {
      const { token } = await signedIn();
      const code = async (body: object) =>
        (await post(token, '/orders/quote', body).expect(422)).body.code;

      expect(await code(quoteBody({ dropoffs: [] }))).toBe('NO_DROPOFFS');
      const eleven = Array.from({ length: 11 }, (_, index) => ({
        clientId: `d${index}`,
        lat: 5.04 + index * 0.001,
        lng: 7.92,
        address: `Drop ${index}, Uyo`,
      }));
      expect(await code(quoteBody({ dropoffs: eleven }))).toBe(
        'MAX_DROPS_EXCEEDED',
      );
      const lagos = {
        clientId: 'x',
        lat: 6.5244,
        lng: 3.3792,
        address: 'Lagos',
      };
      expect(await code(quoteBody({ dropoffs: [lagos] }))).toBe(
        'OUT_OF_SERVICE_AREA',
      );
      const same = {
        clientId: 'x',
        lat: pickup.lat,
        lng: pickup.lng,
        address: 'Same',
      };
      expect(await code(quoteBody({ dropoffs: [same] }))).toBe(
        'DROP_SAME_AS_PICKUP',
      );
      const twins = [drops[0], drops[0]];
      expect(await code(quoteBody({ dropoffs: twins }))).toBe(
        'VALIDATION_ERROR',
      );
    });
  });

  describe('create, pay and read', () => {
    it('places a card order, then activates it when the payment succeeds', async () => {
      const user = await signedIn();
      const created = await placeOrder(
        user.token,
        { type: 'PAYSTACK', saveCard: true },
        {
          quote: { promoCode: 'LIGHT10' },
        },
      );

      expect(created.payment).toMatchObject({
        amount: 2340,
        publicKey: 'pk_test_fake',
      });
      expect(created.credit).toBeUndefined();
      expect(payments.started.at(-1)).toMatchObject({
        userId: user.id,
        orderId: created.order.id,
        amount: 2340,
        saveCard: true,
      });

      const order = created.order as unknown as {
        code: string;
        status: string;
        paymentStatus: string;
        paymentMethod: string;
        discount: number;
        trackingToken: string;
        stops: {
          type: string;
          sequence: number;
          deliveryOtp?: string;
          notes?: string;
          contactName: string;
        }[];
        events: { label: string }[];
      };
      expect(order.code).toMatch(/^LX-\d{5,}$/);
      expect(order).toMatchObject({
        status: 'PENDING_PAYMENT',
        paymentStatus: 'INITIATED',
        paymentMethod: 'Paystack',
        discount: 260,
      });
      expect(order.trackingToken.length).toBeGreaterThan(20);
      expect(order.stops.map((stop) => [stop.type, stop.sequence])).toEqual([
        ['PICKUP', 0],
        ['DROPOFF', 1],
        ['DROPOFF', 2],
        ['DROPOFF', 3],
      ]);
      expect(order.stops[0].deliveryOtp).toBeUndefined();
      for (const stop of order.stops.slice(1)) {
        expect(stop.deliveryOtp).toMatch(/^\d{6}$/);
      }
      // d1 (Blue gate) is the second nearest drop.
      expect(order.stops[2]).toMatchObject({
        contactName: 'Recipient 1',
        notes: 'Blue gate',
      });
      expect(order.events.map((event) => event.label)).toEqual([
        'Order placed',
      ]);
      // Delivery codes go out only once the order is paid.
      expect(sent.sms.some((sms) => sms.message.includes(order.code))).toBe(
        false,
      );

      const [redemption] = (await db.query(
        `SELECT discount FROM promo_redemptions WHERE order_id = $1`,
        [created.order.id],
      )) as { discount: number }[];
      expect(redemption.discount).toBe(260);

      await paid(user.id, created.order.id, 2340);
      const active = await waitForStatus(
        user.token,
        created.order.id,
        'SEARCHING_RIDER',
      );
      expect(active.paymentStatus).toBe('SUCCESS');
      expect(active.events.at(-1).label).toBe(
        'Payment confirmed. Finding a rider',
      );

      // A repeated webhook changes nothing.
      await paid(user.id, created.order.id, 2340);
      const again = await get(user.token, `/orders/${created.order.id}`).expect(
        200,
      );
      expect(again.body.events).toHaveLength(2);

      const codes = active.stops
        .slice(1)
        .map((stop: { deliveryOtp: string }) => stop.deliveryOtp);
      const texts = sent.sms.filter((sms) => sms.message.includes(order.code));
      expect(texts).toHaveLength(3);
      for (const otp of codes) {
        expect(texts.some((sms) => sms.message.includes(otp))).toBe(true);
      }
      expect(
        sent.notifications.some(
          (n) => n.userId === user.id && n.message.title === 'Payment received',
        ),
      ).toBe(true);
    });

    it('uses a quote once, for its owner, before it expires, for the same drops', async () => {
      const user = await signedIn();
      const other = await signedIn();

      const { quoteId } = await quote(user.token);
      const stolen = await post(
        other.token,
        '/orders',
        orderBody(quoteId, { type: 'PAYSTACK' }),
      );
      expect(stolen.status).toBe(410);
      expect(stolen.body).toMatchObject({
        code: 'QUOTE_EXPIRED',
        message: 'Prices changed. Please review your order again.',
      });

      const changed = orderBody(quoteId, { type: 'PAYSTACK' }) as {
        dropoffs: unknown[];
      };
      changed.dropoffs = changed.dropoffs.slice(0, 2);
      await post(user.token, '/orders', changed).expect(410);

      await post(
        user.token,
        '/orders',
        orderBody(quoteId, { type: 'PAYSTACK' }),
      ).expect(201);
      await post(
        user.token,
        '/orders',
        orderBody(quoteId, { type: 'PAYSTACK' }),
      ).expect(410);

      const late = await quote(user.token);
      await db.query(
        `UPDATE quotes SET expires_at = now() - interval '1 second' WHERE id = $1`,
        [late.quoteId],
      );
      await post(
        user.token,
        '/orders',
        orderBody(late.quoteId, { type: 'PAYSTACK' }),
      ).expect(410);
    });

    it('accepts multipart with a payload part and a package photo', async () => {
      const user = await signedIn();
      const { quoteId } = await quote(user.token);
      const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        'base64',
      );
      const response = await http()
        .post('/api/v1/orders')
        .auth(user.token, { type: 'bearer' })
        .field(
          'payload',
          JSON.stringify(orderBody(quoteId, { type: 'PAYSTACK' })),
        )
        .attach('packagePhoto', png, {
          filename: 'parcel.png',
          contentType: 'image/png',
        })
        .expect(201);
      expect(response.body.order.status).toBe('PENDING_PAYMENT');

      const { quoteId: second } = await quote(user.token);
      await http()
        .post('/api/v1/orders')
        .auth(user.token, { type: 'bearer' })
        .field('payload', '{not json')
        .expect(422);
      await http()
        .post('/api/v1/orders')
        .auth(user.token, { type: 'bearer' })
        .field(
          'payload',
          JSON.stringify(orderBody(second, { type: 'PAYSTACK' })),
        )
        .attach('packagePhoto', Buffer.from('hello'), {
          filename: 'notes.txt',
          contentType: 'text/plain',
        })
        .expect(422);
    });

    it('checks the schedule', async () => {
      const user = await signedIn();
      const { quoteId } = await quote(user.token);
      const soon = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      const response = await post(
        user.token,
        '/orders',
        orderBody(quoteId, { type: 'PAYSTACK' }, { scheduledFor: soon }),
      ).expect(422);
      expect(response.body).toMatchObject({
        code: 'INVALID_SCHEDULE',
        message: 'Pick a time at least 1 hour from now.',
      });
    });

    it('waits for a scheduled time, then releases it 30 minutes before', async () => {
      const user = await signedIn();
      // Noon in Lagos, two days from now: always inside operating hours.
      const noon = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
      noon.setUTCHours(11, 0, 0, 0);
      const created = await placeOrder(
        user.token,
        { type: 'PAYSTACK' },
        {
          order: { scheduledFor: noon.toISOString() },
        },
      );
      await paid(user.id, created.order.id, created.order.total);
      const scheduled = await waitForStatus(
        user.token,
        created.order.id,
        'SCHEDULED',
      );
      expect(scheduled.scheduledFor).toBe(noon.toISOString());

      const scheduledList = await get(
        user.token,
        '/orders?tab=scheduled',
      ).expect(200);
      expect(
        scheduledList.body.items.map((o: { id: string }) => o.id),
      ).toContain(created.order.id);

      const { OrderLifecycleService } =
        await import('../src/modules/orders/order-lifecycle.service.js');
      await app
        .get(OrderLifecycleService)
        .releaseScheduled(new Date(noon.getTime() - 20 * 60 * 1000));
      await waitForStatus(user.token, created.order.id, 'SEARCHING_RIDER');
    });

    it('pays with Light Credit, alone or with a card for the rest', async () => {
      const covered = await signedIn();
      credit.balances.set(covered.id, 5000);
      const full = await placeOrder(covered.token, { type: 'CREDIT' });
      expect(full.payment).toBeNull();
      expect(full.credit).toEqual({ applied: 2600, remainder: 0 });
      expect(full.order).toMatchObject({
        status: 'SEARCHING_RIDER',
        paymentStatus: 'SUCCESS',
        paymentMethod: 'Light Credit',
        creditUsed: 2600,
      });

      const partly = await signedIn();
      credit.balances.set(partly.id, 1000);
      const mixed = await placeOrder(partly.token, { type: 'CREDIT' });
      expect(mixed.credit).toEqual({ applied: 1000, remainder: 1600 });
      expect(mixed.payment).toMatchObject({ amount: 1600 });
      expect(mixed.order).toMatchObject({
        status: 'PENDING_PAYMENT',
        paymentMethod: 'Light Credit + Paystack',
        creditUsed: 1000,
      });
      expect(credit.holds.get(mixed.order.id)).toBe(1000);
    });

    it('refuses credit to non-subscribers and to empty balances, and pay on delivery while it is off', async () => {
      const user = await signedIn();
      let response = await post(
        user.token,
        '/orders',
        orderBody((await quote(user.token)).quoteId, { type: 'CREDIT' }),
      ).expect(403);
      expect(response.body.code).toBe('NOT_SUBSCRIBED');

      credit.balances.set(user.id, 0);
      response = await post(
        user.token,
        '/orders',
        orderBody((await quote(user.token)).quoteId, { type: 'CREDIT' }),
      ).expect(422);
      expect(response.body.code).toBe('INSUFFICIENT_CREDIT');

      response = await post(
        user.token,
        '/orders',
        orderBody((await quote(user.token)).quoteId, {
          type: 'PAY_ON_DELIVERY',
        }),
      ).expect(403);
      expect(response.body.code).toBe('PAY_ON_DELIVERY_DISABLED');

      // A refused order gives the quote back.
      const { quoteId } = await quote(user.token);
      await post(
        user.token,
        '/orders',
        orderBody(quoteId, { type: 'CREDIT' }),
      ).expect(422);
      await post(
        user.token,
        '/orders',
        orderBody(quoteId, { type: 'PAYSTACK' }),
      ).expect(201);
    });

    it('lists by tab, newest first, and hides other users’ orders', async () => {
      const user = await signedIn();
      const first = await placeOrder(user.token);
      const second = await placeOrder(user.token);
      await setOrder(first.order.id, `status = 'COMPLETED', closed_at = now()`);

      const active = await get(user.token, '/orders').expect(200);
      expect(active.body.items.map((o: { id: string }) => o.id)).toEqual([
        second.order.id,
      ]);
      expect(active.body).toMatchObject({ page: 1, hasMore: false });
      const done = await get(user.token, '/orders?tab=completed').expect(200);
      expect(done.body.items.map((o: { id: string }) => o.id)).toEqual([
        first.order.id,
      ]);
      const all = await get(user.token, '/orders?tab=all').expect(200);
      expect(all.body.items.map((o: { id: string }) => o.id)).toEqual([
        second.order.id,
        first.order.id,
      ]);
      await get(user.token, '/orders?tab=weird').expect(422);

      const other = await signedIn();
      await get(other.token, `/orders/${first.order.id}`).expect(404);
      await get(other.token, '/orders/not-a-uuid').expect(404);
      expect(
        (await get(other.token, '/orders?tab=all').expect(200)).body.items,
      ).toEqual([]);
    });
  });

  describe('cancel', () => {
    it('refunds a paid card order in full before a rider is assigned', async () => {
      const user = await signedIn();
      const { order } = await placeOrder(user.token);
      await paid(user.id, order.id, 2600);
      await waitForStatus(user.token, order.id, 'SEARCHING_RIDER');

      const response = await post(user.token, `/orders/${order.id}/cancel`, {
        reason: 'Changed my mind',
      }).expect(200);
      expect(response.body).toMatchObject({
        status: 'CANCELLED',
        cancelReason: 'Changed my mind',
        paymentStatus: 'REFUND_PENDING',
        refund: { status: 'REFUND_PENDING', amount: 2600 },
      });
      expect(response.body.closedAt).toBeDefined();
      expect(response.body.events.at(-1).label).toBe('Order cancelled');
      expect(payments.refunds).toContainEqual({
        orderId: order.id,
        amount: 2600,
      });

      const again = await post(
        user.token,
        `/orders/${order.id}/cancel`,
        {},
      ).expect(200);
      expect(again.body.events).toHaveLength(response.body.events.length);

      const refunded: PaymentRefundedEvent = {
        reference: 'LX_refund',
        orderId: order.id,
        amount: 2600,
      };
      await emitter.emitAsync(EVENTS.paymentRefunded, refunded);
      const later = await waitForStatus(user.token, order.id, 'CANCELLED');
      for (
        let attempt = 0;
        attempt < 20 && later.paymentStatus !== 'REFUNDED';
        attempt += 1
      ) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        Object.assign(
          later,
          (await get(user.token, `/orders/${order.id}`)).body,
        );
      }
      expect(later.refund).toEqual({ status: 'REFUNDED', amount: 2600 });
    });

    it('keeps the fee from what was paid and puts the rest in Light Credit once a rider is assigned', async () => {
      const user = await signedIn();
      credit.balances.set(user.id, 1000);
      const { order } = await placeOrder(user.token, { type: 'CREDIT' });
      await paid(user.id, order.id, 1600);
      await waitForStatus(user.token, order.id, 'SEARCHING_RIDER');
      await setOrder(order.id, `status = 'RIDER_ASSIGNED', rider_id = $2`, [
        randomUUID(),
      ]);

      const response = await post(
        user.token,
        `/orders/${order.id}/cancel`,
        {},
      ).expect(200);
      expect(response.body).toMatchObject({
        status: 'CANCELLED',
        paymentStatus: 'SUCCESS',
        creditUsed: 1000,
        creditReturned: 1600,
      });
      expect(response.body.refund).toBeUndefined();
      expect(credit.releases).toContainEqual({ orderId: order.id, fee: 1000 });
      expect(credit.returns).toContainEqual({
        orderId: order.id,
        amount: 1600,
      });
      expect(payments.refunds.some((r) => r.orderId === order.id)).toBe(false);
      expect(
        sent.notifications.find(
          (n) => n.userId === user.id && n.message.title === 'Order cancelled',
        )?.message.body,
      ).toMatch(/cancelled\. ₦1,600 returned to your Light Credit\.$/);
    });

    it('keeps the fee and refunds the rest to the card without a Light plan', async () => {
      const user = await signedIn();
      const { order } = await placeOrder(user.token);
      await paid(user.id, order.id, 2600);
      await waitForStatus(user.token, order.id, 'SEARCHING_RIDER');
      await setOrder(order.id, `status = 'RIDER_ASSIGNED', rider_id = $2`, [
        randomUUID(),
      ]);

      const response = await post(
        user.token,
        `/orders/${order.id}/cancel`,
        {},
      ).expect(200);
      expect(response.body).toMatchObject({
        status: 'CANCELLED',
        paymentStatus: 'REFUND_PENDING',
        refund: { status: 'REFUND_PENDING', amount: 1600 },
      });
      expect(response.body.creditReturned ?? null).toBeNull();
      expect(credit.returns.some((r) => r.orderId === order.id)).toBe(false);
      expect(payments.refunds).toContainEqual({
        orderId: order.id,
        amount: 1600,
      });
    });

    it('cancels an unpaid order for free and gives the promo back', async () => {
      const user = await signedIn();
      const { order } = await placeOrder(
        user.token,
        { type: 'PAYSTACK' },
        {
          quote: { promoCode: 'LIGHT10' },
        },
      );
      const response = await post(
        user.token,
        `/orders/${order.id}/cancel`,
        {},
      ).expect(200);
      expect(response.body.refund).toBeUndefined();
      expect(
        payments.refunds.some((refund) => refund.orderId === order.id),
      ).toBe(false);
      const rows = (await db.query(
        `SELECT 1 FROM promo_redemptions WHERE order_id = $1`,
        [order.id],
      )) as unknown[];
      expect(rows).toHaveLength(0);

      // Paid anyway (an open Paystack tab): the money goes back.
      await paid(user.id, order.id, 2340);
      for (let attempt = 0; attempt < 20; attempt += 1) {
        if (payments.refunds.some((refund) => refund.orderId === order.id))
          break;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      expect(payments.refunds).toContainEqual({
        orderId: order.id,
        amount: 2340,
      });
    });

    it('refuses once the package is picked up', async () => {
      const user = await signedIn();
      const { order } = await placeOrder(user.token);
      await setOrder(order.id, `status = 'IN_TRANSIT'`);
      const response = await post(
        user.token,
        `/orders/${order.id}/cancel`,
        {},
      ).expect(409);
      expect(response.body).toEqual({
        code: 'CANCEL_NOT_ALLOWED',
        message:
          'This order was picked up, so it can only be cancelled by support.',
      });
    });

    it('abandons orders left unpaid for 30 minutes', async () => {
      const user = await signedIn();
      credit.balances.set(user.id, 500);
      const { order } = await placeOrder(user.token, { type: 'CREDIT' });
      await setOrder(order.id, `created_at = now() - interval '31 minutes'`);

      const { OrderLifecycleService } =
        await import('../src/modules/orders/order-lifecycle.service.js');
      await app.get(OrderLifecycleService).abandonUnpaid();

      const response = await get(user.token, `/orders/${order.id}`).expect(200);
      expect(response.body).toMatchObject({
        status: 'CANCELLED',
        paymentStatus: 'ABANDONED',
        cancelReason: 'Payment not completed',
        creditReturned: 500,
      });
      expect(credit.releases).toContainEqual({ orderId: order.id, fee: 0 });
    });
  });

  describe('rating and feedback', () => {
    it('rates a completed delivery once, within 7 days', async () => {
      const user = await signedIn();
      const { order } = await placeOrder(user.token);
      const rating = {
        stars: 5,
        tags: ['On time', 'Polite'],
        comment: 'Great',
      };

      let response = await post(
        user.token,
        `/orders/${order.id}/rating`,
        rating,
      ).expect(409);
      expect(response.body.code).toBe('CONFLICT');

      await setOrder(
        order.id,
        `status = 'COMPLETED', rider_id = $2, closed_at = now()`,
        [randomUUID()],
      );
      await post(user.token, `/orders/${order.id}/rating`, rating).expect(200, {
        ok: true,
      });
      response = await post(
        user.token,
        `/orders/${order.id}/rating`,
        rating,
      ).expect(409);
      expect(response.body.code).toBe('ALREADY_RATED');
      const read = await get(user.token, `/orders/${order.id}`).expect(200);
      expect(read.body.rating).toEqual(rating);

      const old = await placeOrder(user.token);
      await setOrder(
        old.order.id,
        `status = 'COMPLETED', rider_id = $2, closed_at = now() - interval '8 days'`,
        [randomUUID()],
      );
      response = await post(
        user.token,
        `/orders/${old.order.id}/rating`,
        rating,
      ).expect(409);
      expect(response.body.code).toBe('RATING_WINDOW_CLOSED');

      await post(user.token, `/orders/${order.id}/rating`, { stars: 6 }).expect(
        422,
      );
    });

    it('takes app feedback once per order', async () => {
      const user = await signedIn();
      const { order } = await placeOrder(user.token);
      await post(user.token, `/orders/${order.id}/app-feedback`, {
        message: ' Love the app ',
      }).expect(200, { ok: true });
      const response = await post(
        user.token,
        `/orders/${order.id}/app-feedback`,
        {
          message: 'Again',
        },
      ).expect(409);
      expect(response.body.code).toBe('ALREADY_SENT');
      const read = await get(user.token, `/orders/${order.id}`).expect(200);
      expect(read.body.appFeedback).toBe('Love the app');
      await post(user.token, `/orders/${order.id}/app-feedback`, {
        message: '  ',
      }).expect(422);
    });
  });

  it('refuses to delete an account while a delivery is in progress', async () => {
    const user = await signedIn();
    const { order } = await placeOrder(user.token);
    await paid(user.id, order.id, 2600);
    await waitForStatus(user.token, order.id, 'SEARCHING_RIDER');
    const response = await http()
      .delete('/api/v1/me')
      .auth(user.token, { type: 'bearer' })
      .send({ reason: 'Other', password: 'Password1!' })
      .expect(409);
    expect(response.body.code).toBe('ACTIVE_ORDER');
  });
});
