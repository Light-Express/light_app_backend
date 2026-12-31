import { createHmac } from 'node:crypto';
import {
  type CheckoutSession,
  type InitializeRequest,
  PaystackClient,
  type PaystackStatus,
  type PaystackTransaction,
} from './paystack.port';

/** Signs fake webhooks; tests use it to send ones the app accepts. */
export const FAKE_WEBHOOK_SECRET = 'fake-paystack-webhook-secret';

interface FakeTransaction {
  request: InitializeRequest;
  status: PaystackStatus;
  /** What the customer "paid"; normally the amount asked for. */
  paidKobo: number;
}

/**
 * Paystack for development and tests: every payment succeeds unless a test says otherwise
 * (`fail`, `abandon`, `payAmount`). Nothing leaves the machine.
 */
export class FakePaystack extends PaystackClient {
  readonly publicKey = 'pk_test_fake';
  readonly refunds: { reference: string; amountKobo: number }[] = [];
  readonly deactivated: string[] = [];
  private readonly transactions = new Map<string, FakeTransaction>();
  private readonly outcomes = new Map<string, PaystackStatus>();
  private readonly amounts = new Map<string, number>();

  /** The next verify of `reference` reports a failed payment. */
  fail(reference: string): void {
    this.outcomes.set(reference, 'failed');
  }

  /** The next verify of `reference` reports Paystack reversed the payment. */
  reverse(reference: string): void {
    this.outcomes.set(reference, 'reversed');
  }

  /** The next verify of `reference` reports the checkout was left unpaid. */
  abandon(reference: string): void {
    this.outcomes.set(reference, 'abandoned');
  }

  /** The customer pays a different amount (a tampered checkout). */
  payAmount(reference: string, kobo: number): void {
    this.amounts.set(reference, kobo);
  }

  initialize(request: InitializeRequest): Promise<CheckoutSession> {
    this.transactions.set(request.reference, {
      request,
      status: 'abandoned',
      paidKobo: request.amountKobo,
    });
    return Promise.resolve({
      accessCode: `ac_fake_${request.reference}`,
      authorizationUrl: `https://checkout.paystack.com/fake-${request.reference}`,
    });
  }

  verify(reference: string): Promise<PaystackTransaction> {
    const known = this.transactions.get(reference);
    if (!known) {
      // As Paystack answers for a reference it never saw.
      return Promise.reject(new Error('Transaction reference not found'));
    }
    const status = this.outcomes.get(reference) ?? 'success';
    this.outcomes.delete(reference);
    const amountKobo = this.amounts.get(reference) ?? known.paidKobo;
    return Promise.resolve(
      this.transaction(reference, status, amountKobo, known.request.email),
    );
  }

  chargeAuthorization(
    request: InitializeRequest & { authorizationCode: string },
  ): Promise<PaystackTransaction> {
    this.transactions.set(request.reference, {
      request,
      status: 'success',
      paidKobo: request.amountKobo,
    });
    return this.verify(request.reference);
  }

  refund(reference: string, amountKobo: number): Promise<void> {
    this.refunds.push({ reference, amountKobo });
    return Promise.resolve();
  }

  deactivateAuthorization(authorizationCode: string): Promise<void> {
    this.deactivated.push(authorizationCode);
    return Promise.resolve();
  }

  signatureFor(rawBody: Buffer): string {
    return createHmac('sha512', FAKE_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');
  }

  private transaction(
    reference: string,
    status: PaystackStatus,
    amountKobo: number,
    email = 'customer@example.com',
  ): PaystackTransaction {
    const paid = status === 'success';
    return {
      id: `fake-${reference}`,
      reference,
      status,
      amountKobo,
      currency: 'NGN',
      channel: paid ? 'card' : null,
      paidAt: paid ? new Date() : null,
      // One test card per customer, so saving it twice keeps one copy.
      authorization: paid
        ? {
            authorizationCode: `AUTH_fake_${reference}`,
            last4: '4081',
            expMonth: '12',
            expYear: '2030',
            brand: 'visa',
            signature: `SIG_fake_${email}`,
            reusable: true,
          }
        : null,
      raw: { fake: true, reference, status },
    };
  }
}
