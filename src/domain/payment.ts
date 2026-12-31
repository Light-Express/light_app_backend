export const PAYMENT_STATUSES = [
  'INITIATED',
  'SUCCESS',
  'FAILED',
  'ABANDONED',
  'REFUND_PENDING',
  'REFUNDED',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** What the money is for. A Postgres enum (`payment_purpose`); invoices carry it too. */
export const PAYMENT_PURPOSES = [
  'DELIVERY',
  'FOOD_ORDER',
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

/** Whether an invoice email has gone out. A Postgres enum (`invoice_email_status`). */
export const INVOICE_EMAIL_STATUSES = ['QUEUED', 'SENT', 'FAILED'] as const;
export type InvoiceEmailStatus = (typeof INVOICE_EMAIL_STATUSES)[number];
