import type { OrderStatus, StopStatus } from './order';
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
  orderStopChanged: 'order.stop_changed',
  orderUnassigned: 'order.unassigned',
  riderLocation: 'rider.location',
  emailSent: 'email.sent',
  emailGaveUp: 'email.gave_up',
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
  /** Paystack reversed it (as opposed to declining it). */
  reversed: boolean;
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
  /** The rider on the order: the new one on assignment, the previous one when they leave it. */
  riderId?: string;
}

/** For the rider's average rating. */
export interface OrderRatedEvent {
  orderId: string;
  riderId: string;
  stars: number;
}

/** A drop moved on (EN_ROUTE, ARRIVED, DELIVERED, FAILED, RETURNED). For live tracking. */
export interface OrderStopChangedEvent {
  orderId: string;
  userId: string;
  stopId: string;
  status: StopStatus;
  podPhotoUrl?: string;
  receivedBy?: string;
  completedAt?: string;
}

/** Nobody took the order within 10 minutes: an admin has to assign a rider. */
export interface OrderUnassignedEvent {
  orderId: string;
  code: string;
}

/** The rider on an active order moved. For live tracking. */
export interface RiderLocationEvent {
  orderId: string;
  lat: number;
  lng: number;
  heading?: number;
  at: string;
  etaMinutes?: number;
}

/** A tagged email went out, e.g. tag "invoice:<id>". Only emails queued with a tag announce this. */
export interface EmailSentEvent {
  tag: string;
  attempts: number;
}

/** A tagged email failed every retry. */
export interface EmailGaveUpEvent {
  tag: string;
  attempts: number;
  error: string;
}
