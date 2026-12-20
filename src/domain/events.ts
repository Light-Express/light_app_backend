import type { OrderStatus } from './order';
import type { PaymentPurpose } from './payment';

/**
 * In-process events (`@nestjs/event-emitter`): "something happened", for modules that react
 * without being called. Names and payloads are a contract between modules; change both sides.
 */
export const EVENTS = {
  paymentSucceeded: 'payment.succeeded',
  paymentFailed: 'payment.failed',
  paymentRefunded: 'payment.refunded',
  orderCreated: 'order.created',
  orderActivated: 'order.activated',
  orderStatusChanged: 'order.status_changed',
  orderRated: 'order.rated',
} as const;

export interface PaymentSucceededEvent {
  reference: string;
  kind: PaymentPurpose;
  userId: string;
  orderId?: string;
  planId?: string;
  /** Naira. */
  amount: number;
}

export interface PaymentFailedEvent {
  reference: string;
  kind: PaymentPurpose;
  userId: string;
  orderId?: string;
}

/** Paystack confirmed a refund. */
export interface PaymentRefundedEvent {
  reference: string;
  orderId?: string;
  amount: number;
}

export interface OrderCreatedEvent {
  orderId: string;
  userId: string;
}

/** Paid (or needs no payment): riders start searching, unless it is scheduled. */
export interface OrderActivatedEvent {
  orderId: string;
  userId: string;
  scheduledFor: string | null;
}

export interface OrderStatusChangedEvent {
  orderId: string;
  userId: string;
  from: OrderStatus;
  to: OrderStatus;
  etaMinutes?: number;
}

/** For the rider's average rating. */
export interface OrderRatedEvent {
  orderId: string;
  riderId: string;
  stars: number;
}
