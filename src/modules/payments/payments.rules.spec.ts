import { createHmac } from 'node:crypto';
import {
  cardBrand,
  cardLabel,
  invoiceNumber,
  isSettled,
  newReference,
  outcomeOf,
  paidWithLabel,
  PURPOSE_LABELS,
  signatureMatches,
  toKobo,
} from './payments.rules';
import { PaystackHttpClient } from './paystack/paystack.adapter';
import { toTransaction } from './paystack/paystack.mapping';

describe('payment rules', () => {
  it.each([
    [1500, 150000],
    [0.5, 50],
    [1234.565, 123457],
  ])('₦%d is %i kobo', (naira, kobo) => {
    expect(toKobo(naira)).toBe(kobo);
  });

  it('makes references Paystack accepts, one prefix per purpose', () => {
    expect(newReference('DELIVERY')).toMatch(/^LX-ORD-[0-9A-F]{16}$/);
    expect(newReference('SUBSCRIPTION')).toMatch(/^LX-SUB-/);
    expect(newReference('RENEWAL')).toMatch(/^LX-REN-/);
    expect(newReference('TOP_UP')).toMatch(/^LX-TOP-/);
    expect(newReference('DELIVERY')).not.toBe(newReference('DELIVERY'));
  });

  it('treats paid and refunded payments as settled', () => {
    expect(isSettled('SUCCESS')).toBe(true);
    expect(isSettled('REFUND_PENDING')).toBe(true);
    expect(isSettled('REFUNDED')).toBe(true);
    // The app retries with the same reference, so these can still succeed.
    expect(isSettled('INITIATED')).toBe(false);
    expect(isSettled('FAILED')).toBe(false);
    expect(isSettled('ABANDONED')).toBe(false);
  });

  it.each([
    ['success', 'SUCCESS'],
    ['failed', 'FAILED'],
    ['reversed', 'FAILED'],
    ['abandoned', 'ABANDONED'],
    ['ongoing', null],
    ['pending', null],
    ['processing', null],
    ['queued', null],
  ] as const)('Paystack %s means %s', (status, outcome) => {
    expect(outcomeOf(status)).toBe(outcome);
  });

  it('labels cards as the app shows them', () => {
    expect(cardBrand(' VISA ')).toBe('Visa');
    expect(cardBrand('mastercard')).toBe('Mastercard');
    expect(cardBrand('')).toBe('Card');
    expect(cardLabel('Visa', '4081')).toBe('Visa •••• 4081');
  });

  describe('webhook signatures', () => {
    const client = new PaystackHttpClient('sk_test_secret', 'pk_test_public');
    const body = Buffer.from('{"event":"charge.success","data":{"id":1}}');
    const signature = createHmac('sha512', 'sk_test_secret')
      .update(body)
      .digest('hex');

    it('signs the raw body with HMAC-SHA512 of the secret key', () => {
      expect(client.signatureFor(body)).toBe(signature);
    });

    it('accepts the right signature', () => {
      expect(signatureMatches(client.signatureFor(body), signature)).toBe(true);
    });

    it('refuses a missing, wrong or malformed signature', () => {
      const expected = client.signatureFor(body);
      expect(signatureMatches(expected, undefined)).toBe(false);
      expect(signatureMatches(expected, '')).toBe(false);
      expect(signatureMatches(expected, 'not-hex')).toBe(false);
      expect(signatureMatches(expected, signature.slice(0, -2))).toBe(false);
      const other = createHmac('sha512', 'wrong').update(body).digest('hex');
      expect(signatureMatches(expected, other)).toBe(false);
    });

    it('refuses a tampered body', () => {
      const tampered = Buffer.from(
        '{"event":"charge.success","data":{"id":2}}',
      );
      expect(signatureMatches(client.signatureFor(tampered), signature)).toBe(
        false,
      );
    });
  });

  describe('Paystack transactions', () => {
    it('reads a paid transaction and its card', () => {
      const tx = toTransaction({
        id: 4099260516,
        reference: 'LX-ORD-ABC',
        status: 'success',
        amount: 150000,
        currency: 'NGN',
        channel: 'card',
        paid_at: '2026-12-20T10:00:00.000Z',
        authorization: {
          authorization_code: 'AUTH_x',
          last4: '4081',
          exp_month: '12',
          exp_year: '2030',
          brand: 'visa ',
          signature: 'SIG_x',
          reusable: true,
        },
      });
      expect(tx).toMatchObject({
        id: '4099260516',
        reference: 'LX-ORD-ABC',
        status: 'success',
        amountKobo: 150000,
        currency: 'NGN',
        authorization: {
          authorizationCode: 'AUTH_x',
          last4: '4081',
          brand: 'visa',
          reusable: true,
        },
      });
      expect(tx.paidAt?.toISOString()).toBe('2026-12-20T10:00:00.000Z');
    });

    it('treats an unknown status as still pending and a bank transfer as no card', () => {
      const tx = toTransaction({
        reference: 'LX-ORD-ABC',
        status: 'something_new',
        channel: 'bank_transfer',
        authorization: { channel: 'bank_transfer' } as never,
      });
      expect(tx.status).toBe('pending');
      expect(tx.authorization).toBeNull();
    });
  });
});

describe('invoices', () => {
  it('numbers invoices LX-INV-000001 from the sequence', () => {
    expect(invoiceNumber(1)).toBe('LX-INV-000001');
    expect(invoiceNumber(123)).toBe('LX-INV-000123');
    expect(invoiceNumber(1234567)).toBe('LX-INV-1234567');
  });

  it("names how the customer paid from Paystack's channel", () => {
    expect(paidWithLabel('card')).toBe('Card via Paystack');
    expect(paidWithLabel('bank_transfer')).toBe('Bank transfer via Paystack');
    expect(paidWithLabel('something_new')).toBe('Paystack');
    expect(paidWithLabel(null)).toBe('Paystack');
  });

  it('labels every purpose', () => {
    expect(PURPOSE_LABELS.DELIVERY).toBe('Delivery');
    expect(PURPOSE_LABELS.FOOD_ORDER).toBe('Food order');
    expect(PURPOSE_LABELS.TOP_UP).toBe('Credit top-up');
  });
});
