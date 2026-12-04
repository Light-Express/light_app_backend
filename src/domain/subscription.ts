export const PLAN_CODES = ['BASIC', 'PRO', 'PREMIUM'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export const SUBSCRIPTION_STATUSES = [
  'ACTIVE',
  'CANCELLED',
  'EXPIRED',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const CREDIT_TRANSACTION_TYPES = [
  'PLAN_PURCHASE',
  'TOP_UP',
  'RENEWAL',
  'CREDIT_EXPIRED',
  'ORDER_HOLD',
  'ORDER_RELEASE',
  'ORDER_CHARGE',
] as const;
export type CreditTransactionType = (typeof CREDIT_TRANSACTION_TYPES)[number];
