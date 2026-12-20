import type { PaymentStatus } from '../../domain';
import type { OrderResponse } from '../orders/orders.types';

/** How the money is taken: the Paystack checkout in the app, or a saved card charged by us. */
export const CHARGE_METHODS = ['CHECKOUT', 'SAVED_CARD'] as const;
export type ChargeMethod = (typeof CHARGE_METHODS)[number];

/** The app's `SavedCard` (GET /me/cards). */
export interface SavedCardResponse {
  id: string;
  last4: string;
  brand: string;
  expMonth: string;
  expYear: string;
}

/**
 * The app's `VerifyResult` (POST /payments/verify). Only `SUCCESS` means paid; anything else
 * lets the user try again with the same checkout.
 */
export interface VerifyPaymentResponse {
  status: PaymentStatus;
  /** For order payments. */
  order?: OrderResponse;
}
