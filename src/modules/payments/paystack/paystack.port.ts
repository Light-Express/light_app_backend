/**
 * What payments needs from Paystack. Amounts here are in kobo, as Paystack counts them; the rest
 * of the app counts naira. `PaystackHttpClient` talks to the real API; `FakePaystack` stands in
 * for development and tests.
 */

/** A card Paystack can charge again. */
export interface CardAuthorization {
  authorizationCode: string;
  last4: string;
  expMonth: string;
  expYear: string;
  /** "visa", "mastercard", "verve" */
  brand: string;
  /** The same card always has the same signature: used to avoid saving it twice. */
  signature: string;
  reusable: boolean;
}

/** Paystack's own word for where a transaction is. Only `success` means paid. */
export type PaystackStatus =
  | 'success'
  | 'failed'
  | 'abandoned'
  | 'reversed'
  | 'ongoing'
  | 'pending'
  | 'processing'
  | 'queued';

export interface PaystackTransaction {
  id: string;
  reference: string;
  status: PaystackStatus;
  amountKobo: number;
  currency: string;
  channel: string | null;
  paidAt: Date | null;
  authorization: CardAuthorization | null;
  /** The provider's payload as received, kept for support. */
  raw: unknown;
}

export interface InitializeRequest {
  email: string;
  amountKobo: number;
  reference: string;
  metadata: Record<string, string | undefined>;
}

export interface CheckoutSession {
  accessCode: string;
  authorizationUrl: string;
}

export abstract class PaystackClient {
  /** Sent to the app to open checkout. */
  abstract readonly publicKey: string;

  /** Starts a checkout the app opens with `accessCode`. */
  abstract initialize(request: InitializeRequest): Promise<CheckoutSession>;

  /** Where a transaction is now. */
  abstract verify(reference: string): Promise<PaystackTransaction>;

  /** Charges a saved card, with a new reference. */
  abstract chargeAuthorization(
    request: InitializeRequest & { authorizationCode: string },
  ): Promise<PaystackTransaction>;

  /** Refunds part or all of a transaction. Paystack confirms later, by webhook. */
  abstract refund(reference: string, amountKobo: number): Promise<void>;

  /** Stops a saved card from being charged again. */
  abstract deactivateAuthorization(authorizationCode: string): Promise<void>;

  /** The `x-paystack-signature` a genuine webhook with this body carries. */
  abstract signatureFor(rawBody: Buffer): string;
}
