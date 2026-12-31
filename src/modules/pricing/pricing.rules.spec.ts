import { dropPrice, subtotalFor } from './pricing.rules';
import { DEFAULT_PRICING } from './pricing.service';
import type { PricingConfig } from './pricing.types';

describe('pricing rules', () => {
  it('charges the first drop once, then the increment for every other drop', () => {
    expect(subtotalFor(DEFAULT_PRICING, 'STANDARD', 3)).toBe(2100);
    expect(subtotalFor(DEFAULT_PRICING, 'EXPRESS', 3)).toBe(3200);
    expect(subtotalFor(DEFAULT_PRICING, 'STANDARD', 1)).toBe(1500);
    expect(subtotalFor(DEFAULT_PRICING, 'STANDARD', 0)).toBe(0);
  });

  it('prices each drop by its position', () => {
    expect(dropPrice(DEFAULT_PRICING, 'EXPRESS', 1)).toBe(2500);
    expect(dropPrice(DEFAULT_PRICING, 'EXPRESS', 2)).toBe(350);
  });

  it('uses whatever Standard rates it is given (a Basic plan: 1,400 + 280)', () => {
    const basic: PricingConfig = {
      currency: 'NGN',
      maxDrops: 10,
      cancellationFee: 300,
      standard: {
        deliveryType: 'STANDARD',
        firstDropPrice: 1400,
        additionalDropIncrement: 280,
        etaPromise: 'Within 3 hours',
      },
      express: DEFAULT_PRICING.express,
    };
    expect(subtotalFor(basic, 'STANDARD', 3)).toBe(1960);
    expect(subtotalFor(basic, 'EXPRESS', 3)).toBe(3200);
  });
});
