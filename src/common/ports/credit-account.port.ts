/**
 * Light Credit for orders. `orders` uses it; `credit` provides it. Until credit exists nothing
 * provides it, so nobody can pay with credit (403 `NOT_SUBSCRIBED`).
 *
 * Runs inside the caller's transaction (`@Transactional()`), so a failed order never keeps a hold.
 */
export const CREDIT_ACCOUNT = Symbol('CREDIT_ACCOUNT');

export interface CreditAccount {
  /** Credit the user can spend now, or `null` when they are not on a Light plan. */
  balance(userId: string): Promise<number | null>;
  /** Sets `amount` aside for an order so it cannot be spent twice. */
  hold(
    userId: string,
    order: { id: string; code: string },
    amount: number,
  ): Promise<void>;
  /** Gives an order's hold back, keeping `fee` (a cancellation fee). */
  release(userId: string, orderId: string, fee: number): Promise<void>;
  /**
   * Adds money paid by card for a cancelled order, less the cancellation fee, to the user's
   * credit instead of refunding the card.
   */
  returnToCredit(
    userId: string,
    order: { id: string; code: string },
    amount: number,
  ): Promise<void>;
}
