import { formatNaira } from '../../common/money';
import type { PromoType } from './promos.types';

/** The exact reasons the app shows. */
export const PROMO_REASONS = {
  notValid: 'That code is not valid.',
  expired: 'That code has expired.',
  minSpend: (minSubtotal: number) =>
    `Spend at least ${formatNaira(minSubtotal)} to use this code.`,
  alreadyUsed: 'You have already used this code.',
} as const;

interface PromoTerms {
  type: PromoType;
  value: number;
}

/** Naira off `subtotal`; never more than the subtotal. */
export function promoDiscount(promo: PromoTerms, subtotal: number): number {
  const discount =
    promo.type === 'PERCENT'
      ? Math.round((subtotal * promo.value) / 100)
      : promo.value;
  return Math.min(discount, subtotal);
}

/** "10% off" or "₦500 off" */
export function describePromo(promo: PromoTerms): string {
  return promo.type === 'PERCENT'
    ? `${promo.value}% off`
    : `${formatNaira(promo.value)} off`;
}
