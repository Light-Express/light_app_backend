import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { normalizePromoCode, Promo } from './entities/promo.entity';
import { PromoRedemption } from './entities/promo-redemption.entity';
import { PROMO_REASONS, describePromo, promoDiscount } from './promos.rules';
import type { AppliedPromo, PromoValidationResponse } from './promos.types';

type PromoCheck =
  { ok: true; promo: Promo; discount: number } | { ok: false; reason: string };

/** Promo codes. Exported for orders, which applies a code to quotes and orders. */
@Injectable()
export class PromosService {
  constructor(
    @InjectRepository(Promo) private readonly promos: Repository<Promo>,
    @InjectRepository(PromoRedemption)
    private readonly redemptions: Repository<PromoRedemption>,
  ) {}

  /** POST /promos/validate. Checking a code never uses it up. */
  async validate(
    code: string,
    subtotal: number,
    userId: string,
  ): Promise<PromoValidationResponse> {
    const check = await this.check(code, subtotal, userId);
    if (!check.ok) return { valid: false, reason: check.reason };
    return { valid: true, description: describePromo(check.promo) };
  }

  /** For orders: the discount a code gives on `subtotal`, or 0 when it does not apply. */
  async applyPromo(
    code: string,
    subtotal: number,
    userId: string,
  ): Promise<AppliedPromo> {
    const check = await this.check(code, subtotal, userId);
    if (!check.ok) return { discount: 0 };
    return { discount: check.discount, promoId: check.promo.id };
  }

  /** Records that an order used a promo, so it counts towards the limits. */
  async redeem(redemption: {
    promoId: string;
    userId: string;
    orderId: string;
    discount: number;
  }): Promise<void> {
    await this.redemptions.insert(redemption);
  }

  /** Gives the use back, for an order cancelled before it was paid. */
  async releaseForOrder(orderId: string): Promise<void> {
    await this.redemptions.delete({ orderId });
  }

  /** Checks in the order the spec gives, so the user sees the most useful reason. */
  private async check(
    code: string,
    subtotal: number,
    userId: string,
  ): Promise<PromoCheck> {
    const normalized = normalizePromoCode(code);
    const promo = normalized
      ? await this.promos.findOneBy({ code: normalized })
      : null;
    if (!promo?.isActive) return { ok: false, reason: PROMO_REASONS.notValid };

    const now = Date.now();
    const notStarted = promo.startsAt && promo.startsAt.getTime() > now;
    const ended = promo.expiresAt && promo.expiresAt.getTime() < now;
    if (notStarted || ended) {
      return { ok: false, reason: PROMO_REASONS.expired };
    }

    if (promo.minSubtotal !== null && subtotal < promo.minSubtotal) {
      return { ok: false, reason: PROMO_REASONS.minSpend(promo.minSubtotal) };
    }

    if (await this.usedUp(promo, userId)) {
      return { ok: false, reason: PROMO_REASONS.alreadyUsed };
    }

    return { ok: true, promo, discount: promoDiscount(promo, subtotal) };
  }

  /** The user's own limit, or the limit across everyone. */
  private async usedUp(promo: Promo, userId: string): Promise<boolean> {
    const byUser = await this.redemptions.countBy({
      promoId: promo.id,
      userId,
    });
    if (byUser >= promo.perUserLimit) return true;
    if (promo.maxRedemptions === null) return false;
    const total = await this.redemptions.countBy({ promoId: promo.id });
    return total >= promo.maxRedemptions;
  }
}
