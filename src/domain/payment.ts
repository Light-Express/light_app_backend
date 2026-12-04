export const PAYMENT_STATUSES = [
  'INITIATED',
  'SUCCESS',
  'FAILED',
  'ABANDONED',
  'REFUND_PENDING',
  'REFUNDED',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_PURPOSES = [
  'ORDER',
  'SUBSCRIPTION',
  'TOP_UP',
  'RENEWAL',
] as const;
export type PaymentPurpose = (typeof PAYMENT_PURPOSES)[number];

export const PAYMENT_METHOD_TYPES = [
  'CREDIT',
  'PAYSTACK',
  'SAVED_CARD',
  'PAY_ON_DELIVERY',
] as const;
export type PaymentMethodType = (typeof PAYMENT_METHOD_TYPES)[number];
