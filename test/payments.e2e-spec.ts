import { jest } from '@jest/globals';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { createHmac, randomInt, randomUUID } from 'node:crypto';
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
  FAKE_WEBHOOK_SECRET,
  FakePaystack,
} from '../src/modules/payments/paystack/fake.adapter';
import {
  EmailSender,
  type OutgoingEmail,
} from '../src/modules/email/sender/email-sender.port';
import { PaystackClient } from '../src/modules/payments/paystack/paystack.port';
import { migrateTestDatabase } from './support/database';

/**
 * /payments/verify, /webhooks/paystack and /me/cards with the real payments module and the fake
 * Paystack (no PAYSTACK_SECRET_KEY). Orders are real; credit and notifications are faked.
 * Leaves test users, orders and payments behind.
 */
const testUrl = process.env.TEST_DATABASE_URL;
const suite = testUrl ? describe : describe.skip;
// Each test is a dozen round trips to a remote database.
jest.setTimeout(120_000);

const notifications: { userId: string; message: NotificationMessage }[] = [];
const fakeNotifier: Notifier = {
  notify: (userId, message) => {
    notifications.push({ userId, message });
    return Promise.resolve();
  },
  sendSms: () => Promise.resolve(),
};
/** Every email the app sent, instead of ZeptoMail. */
const inbox: OutgoingEmail[] = [];
const fakeSender = {
  send: (email: OutgoingEmail) => {
    inbox.push(email);
    return Promise.resolve();
  },
};

/** Retries `check` every 200 ms for up to 20 s (queues and workers run on their own). */
async function eventually<T>(check: () => Promise<T | undefined>): Promise<T> {
  for (let tries = 0; tries < 100; tries++) {
    const found = await check();
    if (found !== undefined) return found;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Gave up waiting');
}

const fakeCredit: CreditAccount = {
  balance: () => Promise.resolve(null),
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

const pickup = {
  lat: 5.0377,
  lng: 7.9128,
  address: 'Ibom Plaza, Uyo',
  contactName: 'Ada Obi',
  contactPhone: '+2348012345678',
};
const drop = {
  clientId: 'd1',
  lat: 5.0477,
  lng: 7.9128,
  address: 'Ewet Housing, Uyo',
  contactName: 'Recipient',
  contactPhone: '+2348010000000',
};

const quotePickup = {
  lat: pickup.lat,
  lng: pickup.lng,
  address: pickup.address,
};
const quoteDrop = {
  clientId: drop.clientId,
  lat: drop.lat,
  lng: drop.lng,
  address: drop.address,
};

interface PlacedOrder {
  order: { id: string; total: number; status: string };
  payment: {
    reference: string;
    amount: number;
    publicKey: string;
    accessCode?: string;
  } | null;
}

suite('payments (e2e, real database)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  let paystack: FakePaystack;

  const http = () => request(app.getHttpServer());
  const post = (token: string, path: string, body: object) =>
    http().post(`/api/v1${path}`).auth(token, { type: 'bearer' }).send(body);
  const get = (token: string, path: string) =>
    http().get(`/api/v1${path}`).auth(token, { type: 'bearer' });
  const verify = (token: string, reference: string) =>
    post(token, '/payments/verify', { reference });

  const signedIn = async () => {
    const { UsersService } =
      await import('../src/modules/users/users.service.js');
    const { TokenService } =
      await import('../src/modules/auth/token.service.js');
    const { SecurityService } =
      await import('../src/common/security/security.service.js');
    const user = await app.get(UsersService).create({
      fullName: 'Payment Tester',
      email: `payments-${randomUUID()}@example.com`,
      phone: '+2348012345678',
      passwordHash: await app.get(SecurityService).hash('Password1!'),
    });
    const token = await app.get(TokenService).signAccessToken({
      id: user.id,
      role: 'CUSTOMER',
      sessionId: randomUUID(),
    });
    return { id: user.id, token };
  };

  const placeOrder = async (
    token: string,
    payment: object = { type: 'PAYSTACK' },
  ): Promise<PlacedOrder> => {
    const quote = await post(token, '/orders/quote', {
      deliveryType: 'STANDARD',
      pickup: quotePickup,
      dropoffs: [quoteDrop],
    }).expect(200);
    const response = await post(token, '/orders', {
      quoteId: quote.body.quoteId,
      deliveryType: 'STANDARD',
      pickup,
      dropoffs: [drop],
      package: {
        category: 'Documents',
        size: 'SMALL',
        description: 'Signed contract',
        fragile: false,
      },
      scheduledFor: null,
      payment,
    }).expect(201);
    return response.body as PlacedOrder;
  };

  const webhook = (body: object, secret = FAKE_WEBHOOK_SECRET) => {
    const raw = JSON.stringify(body);
    const signature = createHmac('sha512', secret).update(raw).digest('hex');
    return http()
      .post('/api/v1/webhooks/paystack')
      .set('Content-Type', 'application/json')
      .set('x-paystack-signature', signature)
      .send(raw);
  };

  const paymentRow = async (reference: string) => {
    const rows = (await db.query(
      'SELECT status, amount, refunded_amount, card_id, failure_reason FROM payments WHERE reference = $1',
      [reference],
    )) as {
      status: string;
      amount: number;
      refunded_amount: number;
      card_id: string | null;
      failure_reason: string | null;
    }[];
    return rows[0];
  };

  beforeAll(async () => {
    await migrateTestDatabase(testUrl!);
    initializeTransactionalContext();
    const { AppModule } = await import('../src/app.module.js');
    const { INVOICE_DELAY_MS } =
      await import('../src/modules/payments/invoices.service.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, FakePortsModule],
    })
      .overrideProvider(EmailSender)
      .useValue(fakeSender)
      // Invoices are made at once here instead of 20 s after the payment.
      .overrideProvider(INVOICE_DELAY_MS)
      .useValue(0)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      rawBody: true,
    });
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    paystack = app.get(PaystackClient) as FakePaystack;
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  describe('checkout', () => {
    it('starts a Paystack checkout and activates the order once verified', async () => {
      const user = await signedIn();
      const { order, payment } = await placeOrder(user.token);
      expect(order.status).toBe('PENDING_PAYMENT');
      expect(payment).toMatchObject({
        amount: order.total,
        publicKey: 'pk_test_fake',
      });
      expect(payment!.reference).toMatch(/^LX-ORD-[0-9A-F]{16}$/);
      expect(payment!.accessCode).toBeDefined();
      expect((await paymentRow(payment!.reference)).status).toBe('INITIATED');

      const response = await verify(user.token, payment!.reference).expect(200);
      expect(response.body).toMatchObject({
        status: 'SUCCESS',
        order: {
          id: order.id,
          status: 'SEARCHING_RIDER',
          paymentStatus: 'SUCCESS',
        },
      });
      expect(
        notifications.some(
          (sent) =>
            sent.userId === user.id &&
            sent.message.title === 'Payment received',
        ),
      ).toBe(true);

      // Verifying again changes nothing.
      const again = await verify(user.token, payment!.reference).expect(200);
      expect(again.body.status).toBe('SUCCESS');
      expect(again.body.order.events).toHaveLength(
        response.body.order.events.length,
      );
    });

    it('only verifies your own payments', async () => {
      const owner = await signedIn();
      const other = await signedIn();
      const { payment } = await placeOrder(owner.token);
      const response = await verify(other.token, payment!.reference).expect(
        404,
      );
      expect(response.body.code).toBe('PAYMENT_NOT_FOUND');
      await verify(owner.token, 'LX-ORD-UNKNOWN').expect(404);
      await post(owner.token, '/payments/verify', {}).expect(422);
      await http()
        .post('/api/v1/payments/verify')
        .send({ reference: payment!.reference })
        .expect(401);
    });

    it('lets the user try again after a failed payment', async () => {
      const user = await signedIn();
      const { order, payment } = await placeOrder(user.token);
      paystack.fail(payment!.reference);

      const failed = await verify(user.token, payment!.reference).expect(200);
      expect(failed.body).toMatchObject({
        status: 'FAILED',
        order: { status: 'PENDING_PAYMENT', paymentStatus: 'FAILED' },
      });
      expect(notifications).toContainEqual({
        userId: user.id,
        message: expect.objectContaining({
          title: 'Payment failed',
          data: { orderId: order.id },
        }),
      });

      // Paystack repeating the same failure announces nothing new.
      paystack.fail(payment!.reference);
      await verify(user.token, payment!.reference).expect(200);
      const failureNotices = notifications.filter(
        (sent) =>
          sent.userId === user.id && sent.message.title === 'Payment failed',
      );
      expect(failureNotices).toHaveLength(1);

      const retried = await verify(user.token, payment!.reference).expect(200);
      expect(retried.body).toMatchObject({
        status: 'SUCCESS',
        order: { status: 'SEARCHING_RIDER', paymentStatus: 'SUCCESS' },
      });
    });

    it('reports an abandoned checkout and keeps the order waiting', async () => {
      const user = await signedIn();
      const { payment } = await placeOrder(user.token);
      paystack.abandon(payment!.reference);
      const response = await verify(user.token, payment!.reference).expect(200);
      expect(response.body).toMatchObject({
        status: 'ABANDONED',
        order: { status: 'PENDING_PAYMENT' },
      });
    });

    it('refuses a payment for the wrong amount', async () => {
      const user = await signedIn();
      const { payment } = await placeOrder(user.token);
      paystack.payAmount(payment!.reference, 100);
      const response = await verify(user.token, payment!.reference).expect(200);
      expect(response.body).toMatchObject({
        status: 'FAILED',
        order: { status: 'PENDING_PAYMENT' },
      });
      expect((await paymentRow(payment!.reference)).failure_reason).toMatch(
        /amount/i,
      );
    });

    it('refunds a payment that arrives after the order was cancelled', async () => {
      const user = await signedIn();
      const { order, payment } = await placeOrder(user.token);
      await post(user.token, `/orders/${order.id}/cancel`, {}).expect(200);

      const response = await verify(user.token, payment!.reference).expect(200);
      expect(response.body.order).toMatchObject({
        status: 'CANCELLED',
        paymentStatus: 'REFUND_PENDING',
      });
      expect(paystack.refunds).toContainEqual({
        reference: payment!.reference,
        amountKobo: order.total * 100,
      });
      expect(notifications).toContainEqual({
        userId: user.id,
        message: expect.objectContaining({ title: 'Refund on the way' }),
      });
    });
  });

  describe('webhook', () => {
    /** Paystack's numeric ids; unique enough across test runs on a shared database. */
    const eventId = () => randomInt(1, 2 ** 47);
    const chargeSuccess = (reference: string, amountKobo: number) => ({
      event: 'charge.success',
      data: {
        id: eventId(),
        reference,
        status: 'success',
        amount: amountKobo,
        currency: 'NGN',
        channel: 'card',
        paid_at: new Date().toISOString(),
      },
    });

    it('rejects a bad signature', async () => {
      const response = await webhook(
        chargeSuccess('LX-ORD-X', 100),
        'not-the-secret',
      ).expect(401);
      expect(response.body.code).toBe('UNAUTHORIZED');
      await http()
        .post('/api/v1/webhooks/paystack')
        .send({ event: 'charge.success' })
        .expect(401);
    });

    it('activates the order once, however often Paystack sends it', async () => {
      const user = await signedIn();
      const { order, payment } = await placeOrder(user.token);
      const event = chargeSuccess(payment!.reference, order.total * 100);

      await webhook(event).expect(200);
      const detail = await get(user.token, `/orders/${order.id}`).expect(200);
      expect(detail.body).toMatchObject({
        status: 'SEARCHING_RIDER',
        paymentStatus: 'SUCCESS',
      });

      await webhook(event).expect(200);
      // A different delivery of the same charge (verify racing the webhook) is also a no-op.
      await verify(user.token, payment!.reference).expect(200);
      const after = await get(user.token, `/orders/${order.id}`).expect(200);
      expect(after.body.events).toHaveLength(detail.body.events.length);
      const stored = (await db.query(
        'SELECT processed_at FROM webhook_events WHERE event_id = $1',
        [`charge.success:${event.data.id}`],
      )) as { processed_at: Date | null }[];
      expect(stored).toHaveLength(1);
      expect(stored[0].processed_at).not.toBeNull();
    });

    it('acknowledges events it does not handle', async () => {
      const id = eventId();
      await webhook({
        event: 'customeridentification.success',
        data: { id },
      }).expect(200);
      const stored = (await db.query(
        'SELECT processed_at FROM webhook_events WHERE event_id = $1',
        [`customeridentification.success:${id}`],
      )) as { processed_at: Date | null }[];
      expect(stored).toHaveLength(1);
      expect(stored[0].processed_at).not.toBeNull();
    });

    it('marks a refund done when Paystack confirms it', async () => {
      const user = await signedIn();
      const { order, payment } = await placeOrder(user.token);
      await verify(user.token, payment!.reference).expect(200);
      const cancelled = await post(
        user.token,
        `/orders/${order.id}/cancel`,
        {},
      ).expect(200);
      expect(cancelled.body.refund).toEqual({
        status: 'REFUND_PENDING',
        amount: order.total,
      });
      expect(await paymentRow(payment!.reference)).toMatchObject({
        status: 'REFUND_PENDING',
        refunded_amount: order.total,
      });

      await webhook({
        event: 'refund.processed',
        data: {
          id: eventId(),
          transaction_reference: payment!.reference,
          amount: order.total * 100,
        },
      }).expect(200);

      expect((await paymentRow(payment!.reference)).status).toBe('REFUNDED');
      const detail = await get(user.token, `/orders/${order.id}`).expect(200);
      expect(detail.body.refund).toEqual({
        status: 'REFUNDED',
        amount: order.total,
      });
    });
  });

  describe('invoices and payment emails', () => {
    const emailOf = async (userId: string) => {
      const [row] = (await db.query('SELECT email FROM users WHERE id = $1', [
        userId,
      ])) as { email: string }[];
      return row.email;
    };
    const mailTo = (to: string, subject: string) =>
      inbox.filter(
        (mail) => mail.to === to && mail.subject.startsWith(subject),
      );
    const invoiceRows = (reference: string) =>
      db.query(
        `SELECT i.* FROM invoices i JOIN payments p ON p.id = i.payment_id WHERE p.reference = $1`,
        [reference],
      ) as Promise<
        {
          invoice_number: string;
          amount: number;
          type: string;
          billed_to_email: string;
          line_items: { description: string; amount: number }[];
          email_status: string;
          emailed_at: Date | null;
        }[]
      >;

    it('makes one invoice for a successful payment and emails it', async () => {
      const user = await signedIn();
      const email = await emailOf(user.id);
      const { order, payment } = await placeOrder(user.token);
      await verify(user.token, payment!.reference).expect(200);

      const invoice = await eventually(async () => {
        const [row] = await invoiceRows(payment!.reference);
        return row?.email_status === 'SENT' ? row : undefined;
      });
      expect(invoice.invoice_number).toMatch(/^LX-INV-\d{6,}$/);
      expect(invoice).toMatchObject({
        amount: order.total,
        type: 'DELIVERY',
        billed_to_email: email,
      });
      expect(invoice.emailed_at).not.toBeNull();
      const lineTotal = invoice.line_items.reduce(
        (total, line) => total + line.amount,
        0,
      );
      expect(lineTotal).toBe(order.total);
      expect(invoice.line_items[0].description).toMatch(/^Drop 1: /);

      const sent = mailTo(email, 'Your Light Express invoice');
      expect(sent).toHaveLength(1);
      expect(sent[0].subject).toBe(
        `Your Light Express invoice ${invoice.invoice_number}`,
      );
      expect(sent[0].html).toContain(payment!.reference);
      expect(sent[0].inlineImages?.[0]?.cid).toBe('lx-logo');

      // Running the job again makes no second invoice and sends nothing.
      const { InvoicesService } =
        await import('../src/modules/payments/invoices.service.js');
      await app.get(InvoicesService).issueAndSend(payment!.reference);
      expect(await invoiceRows(payment!.reference)).toHaveLength(1);
      expect(mailTo(email, 'Your Light Express invoice')).toHaveLength(1);
    });

    it('emails a failed payment once, with its reference', async () => {
      const user = await signedIn();
      const email = await emailOf(user.id);
      const { payment } = await placeOrder(user.token);
      paystack.fail(payment!.reference);
      await verify(user.token, payment!.reference).expect(200);

      const [sent] = await eventually(async () => {
        const found = mailTo(email, "Your payment didn't go through");
        return found.length > 0 ? found : undefined;
      });
      expect(sent.text).toContain(payment!.reference);

      paystack.fail(payment!.reference);
      await verify(user.token, payment!.reference).expect(200);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      expect(mailTo(email, "Your payment didn't go through")).toHaveLength(1);
      expect(await invoiceRows(payment!.reference)).toEqual([]);
    });

    it('emails a reversed payment as reversed', async () => {
      const user = await signedIn();
      const email = await emailOf(user.id);
      const { payment } = await placeOrder(user.token);
      paystack.reverse(payment!.reference);
      const response = await verify(user.token, payment!.reference).expect(200);
      expect(response.body.status).toBe('FAILED');

      const [sent] = await eventually(async () => {
        const found = mailTo(email, 'Your payment was reversed');
        return found.length > 0 ? found : undefined;
      });
      expect(sent.text).toContain(payment!.reference);
    });

    it('re-queues a lost invoice and a stuck invoice email from the safety net', async () => {
      const { InvoicesService } =
        await import('../src/modules/payments/invoices.service.js');
      const invoices = app.get(InvoicesService);
      const user = await signedIn();
      const email = await emailOf(user.id);
      const { payment } = await placeOrder(user.token);
      await verify(user.token, payment!.reference).expect(200);
      const sentInvoice = async () => {
        const [row] = await invoiceRows(payment!.reference);
        return row?.email_status === 'SENT' ? row : undefined;
      };
      const first = await eventually(sentInvoice);
      const later = new Date(Date.now() + 10 * 60 * 1000);
      const anHourAgo = new Date(Date.now() - 60 * 60 * 1000);

      // Payments before INVOICES_SINCE are never touched.
      await db.query('DELETE FROM invoices WHERE invoice_number = $1', [
        first.invoice_number,
      ]);
      expect(
        await invoices.queueMissing(new Date(Date.now() + 60_000), later),
      ).toBe(0);

      // The invoice was lost: it is made again and emailed.
      expect(await invoices.queueMissing(anHourAgo, later)).toBeGreaterThan(0);
      const remade = await eventually(sentInvoice);
      expect(remade.invoice_number).not.toBe(first.invoice_number);
      expect(mailTo(email, 'Your Light Express invoice')).toHaveLength(2);

      // Its email never went out: it is queued again.
      await db.query(
        `UPDATE invoices SET email_status = 'QUEUED', issued_at = now() - interval '1 hour' WHERE invoice_number = $1`,
        [remade.invoice_number],
      );
      expect(await invoices.queueMissing(anHourAgo, later)).toBeGreaterThan(0);
      await eventually(sentInvoice);
      expect(await invoiceRows(payment!.reference)).toHaveLength(1);
      expect(mailTo(email, 'Your Light Express invoice')).toHaveLength(3);
    });

    it('sends nothing for an abandoned checkout', async () => {
      const user = await signedIn();
      const email = await emailOf(user.id);
      const { payment } = await placeOrder(user.token);
      paystack.abandon(payment!.reference);
      await verify(user.token, payment!.reference).expect(200);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      expect(inbox.filter((mail) => mail.to === email)).toEqual([]);
    });
  });

  describe('saved cards', () => {
    it('keeps no card while saved cards are switched off', async () => {
      const config = app.get(ConfigService);
      const realGet = config.get.bind(config);
      const off = jest
        .spyOn(config, 'get')
        .mockImplementation((key: string, options?: unknown) =>
          key === 'SAVE_CARDS_ENABLED' ? false : realGet(key, options as never),
        );
      try {
        const user = await signedIn();
        const order = await placeOrder(user.token, {
          type: 'PAYSTACK',
          saveCard: true,
        });
        await verify(user.token, order.payment!.reference)
          .expect(200)
          .expect((response) => expect(response.body.status).toBe('SUCCESS'));

        await get(user.token, '/me/cards')
          .expect(200)
          .expect((response) => expect(response.body).toEqual([]));
        const [row] = (await db.query(
          'SELECT save_card FROM payments WHERE reference = $1',
          [order.payment!.reference],
        )) as { save_card: boolean }[];
        expect(row.save_card).toBe(false);
      } finally {
        off.mockRestore();
      }
    });

    it('saves a card, charges it on the next order, then removes it', async () => {
      const user = await signedIn();
      const first = await placeOrder(user.token, {
        type: 'PAYSTACK',
        saveCard: true,
      });
      await verify(user.token, first.payment!.reference).expect(200);

      const cards = await get(user.token, '/me/cards').expect(200);
      expect(cards.body).toEqual([
        {
          id: expect.any(String),
          last4: '4081',
          brand: 'Visa',
          expMonth: '12',
          expYear: '2030',
        },
      ]);
      expect(JSON.stringify(cards.body)).not.toContain('AUTH_');
      const cardId = cards.body[0].id as string;

      // Paying with the same card again keeps one copy.
      const repeat = await placeOrder(user.token, {
        type: 'PAYSTACK',
        saveCard: true,
      });
      await verify(user.token, repeat.payment!.reference).expect(200);
      expect(
        (await get(user.token, '/me/cards').expect(200)).body,
      ).toHaveLength(1);

      const second = await placeOrder(user.token, {
        type: 'SAVED_CARD',
        cardId,
      });
      expect(second.payment!.accessCode).toBeUndefined();
      const detail = await get(user.token, `/orders/${second.order.id}`);
      expect(detail.body.paymentMethod).toBe('Visa •••• 4081');

      const charged = await verify(
        user.token,
        second.payment!.reference,
      ).expect(200);
      expect(charged.body).toMatchObject({
        status: 'SUCCESS',
        order: { status: 'SEARCHING_RIDER' },
      });
      expect((await paymentRow(second.payment!.reference)).card_id).toBe(
        cardId,
      );

      const other = await signedIn();
      await get(other.token, '/me/cards')
        .expect(200)
        .expect((response) => expect(response.body).toEqual([]));
      await http()
        .delete(`/api/v1/me/cards/${cardId}`)
        .auth(other.token, { type: 'bearer' })
        .expect(204);
      expect(
        (await get(user.token, '/me/cards').expect(200)).body,
      ).toHaveLength(1);

      await http()
        .delete(`/api/v1/me/cards/${cardId}`)
        .auth(user.token, { type: 'bearer' })
        .expect(204);
      expect((await get(user.token, '/me/cards').expect(200)).body).toEqual([]);
      expect(paystack.deactivated).toContain(
        `AUTH_fake_${repeat.payment!.reference}`,
      );
      await http()
        .delete(`/api/v1/me/cards/${cardId}`)
        .auth(user.token, { type: 'bearer' })
        .expect(204);
    });

    it('fails a saved-card payment whose card was removed', async () => {
      const user = await signedIn();
      const first = await placeOrder(user.token, {
        type: 'PAYSTACK',
        saveCard: true,
      });
      await verify(user.token, first.payment!.reference).expect(200);
      const [card] = (await get(user.token, '/me/cards')).body as {
        id: string;
      }[];

      const order = await placeOrder(user.token, {
        type: 'SAVED_CARD',
        cardId: card.id,
      });
      await http()
        .delete(`/api/v1/me/cards/${card.id}`)
        .auth(user.token, { type: 'bearer' })
        .expect(204);

      const response = await verify(
        user.token,
        order.payment!.reference,
      ).expect(200);
      expect(response.body).toMatchObject({
        status: 'FAILED',
        order: { status: 'PENDING_PAYMENT' },
      });
    });

    it('refuses an order with a card that is not yours', async () => {
      const user = await signedIn();
      const quote = await post(user.token, '/orders/quote', {
        deliveryType: 'STANDARD',
        pickup: quotePickup,
        dropoffs: [quoteDrop],
      }).expect(200);
      const response = await post(user.token, '/orders', {
        quoteId: quote.body.quoteId,
        deliveryType: 'STANDARD',
        pickup,
        dropoffs: [drop],
        package: {
          category: 'Documents',
          size: 'SMALL',
          description: 'Signed contract',
          fragile: false,
        },
        scheduledFor: null,
        payment: { type: 'SAVED_CARD', cardId: randomUUID() },
      }).expect(404);
      expect(response.body.code).toBe('NOT_FOUND');
    });
  });
});
