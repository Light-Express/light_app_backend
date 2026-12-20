import { jest } from '@jest/globals';
import type { Repository } from 'typeorm';
import { CacheService } from '../../common/cache/cache.service';
import type {
  LivePlan,
  LivePlanProvider,
} from '../../common/ports/live-plan.port';
import type { Redis } from '../../lib/redis';
import type { PricingSettings } from './entities/pricing-settings.entity';
import { DEFAULT_PRICING, PricingService } from './pricing.service';

/** Just enough of the Upstash client, backed by a Map. */
const fakeRedis = () => {
  const store = new Map<string, unknown>();
  return {
    store,
    get: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    set: jest.fn((key: string, value: unknown, _options?: unknown) => {
      store.set(key, structuredClone(value));
      return Promise.resolve('OK');
    }),
    del: jest.fn((key: string) => Promise.resolve(store.delete(key) ? 1 : 0)),
  };
};

const ROW: PricingSettings = {
  id: 1,
  maxDrops: 8,
  cancellationFee: 400,
  standardFirstDropPrice: 1600,
  standardAdditionalDropIncrement: 320,
  standardEtaPromise: 'Within 3 hours',
  expressFirstDropPrice: 2700,
  expressAdditionalDropIncrement: 400,
  expressEtaPromise: 'Within 60 minutes',
  updatedAt: new Date(),
};

const BASIC: LivePlan = {
  code: 'BASIC',
  name: 'Light Basic',
  baseCharge: 1400,
  extraStopCharge: 280,
};

const build = (
  row: PricingSettings | null,
  plan: LivePlan | null = null,
  withProvider = true,
) => {
  const redis = fakeRedis();
  const findOneBy = jest.fn(() => Promise.resolve(row));
  const livePlan = jest.fn((_userId: string) => Promise.resolve(plan));
  const provider: LivePlanProvider | null = withProvider ? { livePlan } : null;
  const service = new PricingService(
    { findOneBy } as unknown as Repository<PricingSettings>,
    new CacheService(redis as unknown as Redis, 'le:test'),
    provider,
  );
  return { service, findOneBy, livePlan };
};

describe('PricingService', () => {
  it('reads the settings row', async () => {
    const { service } = build(ROW);
    const pricing = await service.effectivePricing();
    expect(pricing.maxDrops).toBe(8);
    expect(pricing.standard.firstDropPrice).toBe(1600);
    expect(pricing.express.additionalDropIncrement).toBe(400);
    expect(pricing.appliedPlan).toBeUndefined();
  });

  it('falls back to the launch prices when the row is missing', async () => {
    const { service } = build(null);
    expect(await service.effectivePricing()).toEqual(DEFAULT_PRICING);
  });

  it('caches the prices, and forgets them on invalidate', async () => {
    const { service, findOneBy } = build(ROW);
    await service.effectivePricing();
    await service.effectivePricing();
    expect(findOneBy).toHaveBeenCalledTimes(1);

    await service.invalidate();
    await service.effectivePricing();
    expect(findOneBy).toHaveBeenCalledTimes(2);
  });

  it("replaces only Standard with a subscriber's plan rates", async () => {
    const { service, livePlan } = build(ROW, BASIC);
    const pricing = await service.effectivePricing('user-1');

    expect(livePlan).toHaveBeenCalledWith('user-1');
    expect(pricing.appliedPlan).toEqual({ code: 'BASIC', name: 'Light Basic' });
    expect(pricing.standard).toEqual({
      deliveryType: 'STANDARD',
      firstDropPrice: 1400,
      additionalDropIncrement: 280,
      etaPromise: 'Within 3 hours',
    });
    expect(pricing.express.firstDropPrice).toBe(2700);
    expect(pricing.maxDrops).toBe(8);
  });

  it('does not cache plan rates as the base prices', async () => {
    const { service } = build(ROW, BASIC);
    await service.effectivePricing('user-1');
    const guest = await service.effectivePricing();
    expect(guest.standard.firstDropPrice).toBe(1600);
    expect(guest.appliedPlan).toBeUndefined();
  });

  it('uses base prices for users without a plan, guests, or no plan provider', async () => {
    const noPlan = build(ROW, null);
    expect(
      (await noPlan.service.effectivePricing('user-1')).appliedPlan,
    ).toBeUndefined();

    const guest = build(ROW, BASIC);
    await guest.service.effectivePricing();
    expect(guest.livePlan).not.toHaveBeenCalled();

    const noProvider = build(ROW, BASIC, false);
    expect(
      (await noProvider.service.effectivePricing('user-1')).appliedPlan,
    ).toBeUndefined();
  });
});
