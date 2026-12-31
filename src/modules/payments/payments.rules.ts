import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { PaymentPurpose, PaymentStatus } from '../../domain';
import type { PaystackStatus } from './paystack/paystack.port';

/** Money rules for payments. Pure functions. */

const PREFIX: Record<PaymentPurpose, string> = {
  DELIVERY: 'ORD',
  FOOD_ORDER: 'FOD',
  SUBSCRIPTION: 'SUB',
  RENEWAL: 'REN',
  TOP_UP: 'TOP',
};

/** Naira → kobo, the unit Paystack counts in. */
export const toKobo = (naira: number) => Math.round(naira * 100);

/** "LX-ORD-9F2C61A0B4D3E817". Paystack allows only letters, digits, `-`, `.` and `=`. */
export function newReference(kind: PaymentPurpose): string {
  return `LX-${PREFIX[kind]}-${randomBytes(8).toString('hex').toUpperCase()}`;
}

/** Paid, or paid and (being) given back: never charge or activate again. */
export const isSettled = (status: PaymentStatus) =>
  status === 'SUCCESS' || status === 'REFUND_PENDING' || status === 'REFUNDED';

/** What Paystack's answer means for a payment that is not settled yet; `null` = still waiting. */
export function outcomeOf(
  status: PaystackStatus,
): 'SUCCESS' | 'FAILED' | 'ABANDONED' | null {
  if (status === 'success') return 'SUCCESS';
  if (status === 'failed' || status === 'reversed') return 'FAILED';
  if (status === 'abandoned') return 'ABANDONED';
  return null;
}

/** "visa" → "Visa", "mastercard" → "Mastercard". */
export function cardBrand(raw: string): string {
  const brand = raw.trim().toLowerCase();
  if (!brand) return 'Card';
  return brand.charAt(0).toUpperCase() + brand.slice(1);
}

/** "Visa •••• 4081", as the app shows a saved card. */
export const cardLabel = (brand: string, last4: string) =>
  `${brand} •••• ${last4}`;

/** Constant-time comparison of two hex signatures. */
export function signatureMatches(expected: string, received?: string): boolean {
  if (!received) return false;
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(received, 'hex');
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}

/** The failure reason stored when Paystack reverses a payment, so its email says so. */
export const REVERSED_REASON = 'Reversed by Paystack';

/** What the invoice and emails call each purpose. */
export const PURPOSE_LABELS: Record<PaymentPurpose, string> = {
  DELIVERY: 'Delivery',
  FOOD_ORDER: 'Food order',
  SUBSCRIPTION: 'Subscription',
  TOP_UP: 'Credit top-up',
  RENEWAL: 'Subscription renewal',
};

/** "Card via Paystack", from Paystack's channel ("card", "bank_transfer", "ussd", …). */
export function paidWithLabel(channel: string | null): string {
  const labels: Record<string, string> = {
    card: 'Card',
    bank: 'Bank account',
    bank_transfer: 'Bank transfer',
    ussd: 'USSD',
    qr: 'QR code',
    mobile_money: 'Mobile money',
  };
  const label = channel ? labels[channel] : undefined;
  return label ? `${label} via Paystack` : 'Paystack';
}

/** "LX-INV-000123" from the sequence's next value. */
export const invoiceNumber = (sequence: number) =>
  `LX-INV-${String(sequence).padStart(6, '0')}`;
