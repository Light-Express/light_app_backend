import { Inject, Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CacheService } from '../../common/cache/cache.service';
import {
  LIVE_PLAN_PROVIDER,
  type LivePlanProvider,
} from '../../common/ports/live-plan.port';
import { PricingSettings } from './entities/pricing-settings.entity';
import type { DeliveryPricing, PricingConfig } from './pricing.types';

export const PRICING_CACHE_KEY = 'pricing-settings';
const PRICING_CACHE_TTL_SECONDS = 60;

/** Used if the settings row is ever missing; the migration seeds the same values. */
export const DEFAULT_PRICING: PricingConfig = {
  currency: 'NGN',
  maxDrops: 10,
  cancellationFee: 300,
  standard: {
    deliveryType: 'STANDARD',
    firstDropPrice: 1500,
    additionalDropIncrement: 300,
    etaPromise: 'Within 3 hours',
  },
  express: {
    deliveryType: 'EXPRESS',
    firstDropPrice: 2500,
    additionalDropIncrement: 350,
    etaPromise: 'Within 60 minutes',
  },
};

function toPricingConfig(row: PricingSettings): PricingConfig {
  return {
    currency: 'NGN',
    maxDrops: row.maxDrops,
    cancellationFee: row.cancellationFee,
    standard: {
      deliveryType: 'STANDARD',
      firstDropPrice: row.standardFirstDropPrice,
      additionalDropIncrement: row.standardAdditionalDropIncrement,
      etaPromise: row.standardEtaPromise,
    },
    express: {
      deliveryType: 'EXPRESS',
      firstDropPrice: row.expressFirstDropPrice,
      additionalDropIncrement: row.expressAdditionalDropIncrement,
      etaPromise: row.expressEtaPromise,
    },
  };
}

/**
 * Delivery prices, cached in Redis for 60 s. Exported for orders, which prices quotes with
 * `effectivePricing` and the pure functions in `pricing.rules.ts`.
 */
@Injectable()
export class PricingService {
  constructor(
    @InjectRepository(PricingSettings)
    private readonly settings: Repository<PricingSettings>,
    private readonly cache: CacheService,
    @Optional()
    @Inject(LIVE_PLAN_PROVIDER)
    private readonly livePlans: LivePlanProvider | null,
  ) {}

  /** The prices this user pays. A subscriber's plan rates replace Standard; Express never changes. */
  async effectivePricing(userId?: string): Promise<PricingConfig> {
    const base = await this.basePricing();
    if (!userId || !this.livePlans) return base;

    const plan = await this.livePlans.livePlan(userId);
    if (!plan) return base;

    const standard: DeliveryPricing = {
      deliveryType: 'STANDARD',
      firstDropPrice: plan.baseCharge,
      additionalDropIncrement: plan.extraStopCharge,
      etaPromise: base.standard.etaPromise,
    };
    return {
      currency: base.currency,
      appliedPlan: { code: plan.code, name: plan.name },
      maxDrops: base.maxDrops,
      cancellationFee: base.cancellationFee,
      standard,
      express: base.express,
    };
  }

  /** Forget the cached prices on every instance, e.g. after an admin edit. */
  invalidate(): Promise<void> {
    return this.cache.delete(PRICING_CACHE_KEY);
  }

  private async basePricing(): Promise<PricingConfig> {
    const cached = await this.cache.get<PricingConfig>(PRICING_CACHE_KEY);
    if (cached) return cached;

    const row = await this.settings.findOneBy({ id: 1 });
    const pricing = row ? toPricingConfig(row) : DEFAULT_PRICING;
    await this.cache.set(PRICING_CACHE_KEY, pricing, PRICING_CACHE_TTL_SECONDS);
    return pricing;
  }
}
