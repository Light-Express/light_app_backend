import type { DeliveryType } from '../../domain';
import type { DeliveryPricing, PricingConfig } from './pricing.types';

/**
 * The pricing rule (confirmed by the product owner): the nearest drop costs `firstDropPrice`
 * once; every additional drop costs only `additionalDropIncrement`.
 * Standard, 3 drops: 1,500 + 300 + 300 = ₦2,100. Pure functions, shared with orders.
 */

export function pricingFor(
  config: PricingConfig,
  deliveryType: DeliveryType,
): DeliveryPricing {
  return deliveryType === 'EXPRESS' ? config.express : config.standard;
}

/** Price of the drop at `position` (1-based, nearest first). */
export function dropPrice(
  config: PricingConfig,
  deliveryType: DeliveryType,
  position: number,
): number {
  const pricing = pricingFor(config, deliveryType);
  return position <= 1
    ? pricing.firstDropPrice
    : pricing.additionalDropIncrement;
}

/** Sum of the drop prices for `drops` drops, before any discount. */
export function subtotalFor(
  config: PricingConfig,
  deliveryType: DeliveryType,
  drops: number,
): number {
  let subtotal = 0;
  for (let position = 1; position <= drops; position += 1) {
    subtotal += dropPrice(config, deliveryType, position);
  }
  return subtotal;
}
