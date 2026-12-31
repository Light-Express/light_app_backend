import type { DeliveryType, PlanCode } from '../../domain';

/** The app's `DeliveryPricing`. Money is whole naira. */
export interface DeliveryPricing {
  deliveryType: DeliveryType;
  /** Charged once, for the nearest drop. */
  firstDropPrice: number;
  /** Charged for every drop after the first. */
  additionalDropIncrement: number;
  /** "Within 3 hours", or null when no promise is made. */
  etaPromise: string | null;
}

/** Set when `standard` holds a Light plan's rates. */
export interface AppliedPlan {
  code: PlanCode;
  name: string;
}

/** The app's `PricingConfig` (GET /pricing/config). */
export interface PricingConfig {
  currency: 'NGN';
  appliedPlan?: AppliedPlan;
  maxDrops: number;
  cancellationFee: number;
  standard: DeliveryPricing;
  express: DeliveryPricing;
}
