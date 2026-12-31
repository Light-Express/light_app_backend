import { PROMO_REASONS, describePromo, promoDiscount } from './promos.rules';

describe('promo rules', () => {
  it('takes a rounded percentage off', () => {
    expect(promoDiscount({ type: 'PERCENT', value: 10 }, 2100)).toBe(210);
    expect(promoDiscount({ type: 'PERCENT', value: 15 }, 1850)).toBe(278);
    expect(promoDiscount({ type: 'PERCENT', value: 100 }, 1500)).toBe(1500);
  });

  it('takes a flat amount off, never more than the subtotal', () => {
    expect(promoDiscount({ type: 'FLAT', value: 500 }, 2100)).toBe(500);
    expect(promoDiscount({ type: 'FLAT', value: 500 }, 300)).toBe(300);
  });

  it('describes the offer', () => {
    expect(describePromo({ type: 'PERCENT', value: 10 })).toBe('10% off');
    expect(describePromo({ type: 'FLAT', value: 500 })).toBe('₦500 off');
    expect(describePromo({ type: 'FLAT', value: 1500 })).toBe('₦1,500 off');
  });

  it('formats the minimum spend', () => {
    expect(PROMO_REASONS.minSpend(2000)).toBe(
      'Spend at least ₦2,000 to use this code.',
    );
  });
});
