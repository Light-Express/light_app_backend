export const PROMO_TYPES = ['PERCENT', 'FLAT'] as const;
export type PromoType = (typeof PROMO_TYPES)[number];

/** The app's `PromoResult` (POST /promos/validate). A rejected code is not an error. */
export interface PromoValidationResponse {
  valid: boolean;
  /** Why the code was rejected, shown as-is. */
  reason?: string;
  /** "10% off" or "₦500 off" */
  description?: string;
}

/** What orders get when pricing a quote or an order. `discount` is 0 for a rejected code. */
export interface AppliedPromo {
  discount: number;
  promoId?: string;
}
