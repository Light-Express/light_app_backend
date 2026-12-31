/**
 * Card payments for orders. `orders` uses it; `payments` provides it. Until payments exists
 * nothing provides it, and orders paid by card are refused with 503 `PAYMENTS_UNAVAILABLE`.
 */
export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

/** What the app needs to open Paystack checkout. `amount` is in naira. */
export interface PaymentCheckout {
  reference: string;
  amount: number;
  publicKey: string;
  accessCode?: string;
  authorizationUrl?: string;
}

export interface OrderPaymentRequest {
  userId: string;
  orderId: string;
  /** Naira still to pay by card (the total minus any Light Credit). */
  amount: number;
  /** Paystack checkout: keep the card for next time. */
  saveCard?: boolean;
  /** Pay with a card saved earlier. */
  cardId?: string;
}

export interface OrderPaymentStart {
  checkout: PaymentCheckout;
  /** Shown on the order: "Paystack" or "Visa •••• 1234". */
  methodLabel: string;
}

export interface PaymentGateway {
  /** Starts a payment. The order is activated later, by the `payment.succeeded` event. */
  initiate(request: OrderPaymentRequest): Promise<OrderPaymentStart>;
  /** Refunds part of an order's card payment. Finishes later, with the `payment.refunded` event. */
  refund(orderId: string, amount: number): Promise<void>;
}
