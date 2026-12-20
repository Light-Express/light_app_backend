import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { IsNull, LessThan, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { haversineKm, isInServiceArea } from '../../common/geo';
import { AppSettingsService } from '../app-config/app-settings.service';
import { DistanceService } from '../places/distance/distance.port';
import { dropPrice } from '../pricing/pricing.rules';
import { PricingService } from '../pricing/pricing.service';
import type { AppliedPlan } from '../pricing/pricing.types';
import { normalizePromoCode } from '../promos/entities/promo.entity';
import { PromosService } from '../promos/promos.service';
import type { QuoteRequestDto } from './dto/order.dto';
import { toQuoteResponse } from './dto/order.response';
import { Quote } from './entities/quote.entity';
import {
  ETA_MINUTES,
  nearestFirst,
  QUOTE_TTL_MS,
  SAME_PLACE_KM,
} from './orders.rules';
import type { QuoteResponse, QuoteStopResponse } from './orders.types';

const QUOTE_KEEP_MS = 24 * 60 * 60 * 1000;

export const quoteExpired = () =>
  new AppException(
    HttpStatus.GONE,
    ErrorCode.QUOTE_EXPIRED,
    'Prices changed. Please review your order again.',
  );

/** Prices a trip: distances, nearest-first order, a price per drop, then the promo. */
@Injectable()
export class QuotesService {
  constructor(
    @InjectRepository(Quote) private readonly quotes: Repository<Quote>,
    private readonly pricing: PricingService,
    private readonly promos: PromosService,
    private readonly distance: DistanceService,
    private readonly settings: AppSettingsService,
  ) {}

  async quote(
    userId: string,
    request: QuoteRequestDto,
  ): Promise<QuoteResponse> {
    const pricing = await this.pricing.effectivePricing(userId);
    const { pickup, dropoffs, deliveryType } = request;

    if (dropoffs.length === 0) {
      throw this.unprocessable(
        ErrorCode.NO_DROPOFFS,
        'Add at least one drop-off.',
      );
    }
    if (dropoffs.length > pricing.maxDrops) {
      throw this.unprocessable(
        ErrorCode.MAX_DROPS_EXCEEDED,
        `You can add up to ${pricing.maxDrops} drop-offs.`,
      );
    }
    const area = await this.settings.get('serviceArea');
    const outside = [pickup, ...dropoffs].some(
      (point) => !isInServiceArea(point, area),
    );
    if (outside) {
      throw this.unprocessable(
        ErrorCode.OUT_OF_SERVICE_AREA,
        "We don't deliver here yet",
      );
    }
    if (dropoffs.some((drop) => haversineKm(pickup, drop) < SAME_PLACE_KM)) {
      throw this.unprocessable(
        ErrorCode.DROP_SAME_AS_PICKUP,
        "Drop-off can't be the pickup address",
      );
    }

    const measured = await Promise.all(
      dropoffs.map(async (drop) => ({
        clientId: drop.clientId,
        distanceKm: await this.distance.drivingKm(pickup, drop),
      })),
    );
    const stops: QuoteStopResponse[] = nearestFirst(measured).map(
      (drop, index) => ({
        clientId: drop.clientId,
        sequence: index + 1,
        distanceKm: drop.distanceKm,
        price: dropPrice(pricing, deliveryType, index + 1),
      }),
    );
    const subtotal = stops.reduce((sum, stop) => sum + stop.price, 0);

    // A code that does not apply gives no discount; the quote still succeeds.
    let discount = 0;
    let promoCode: string | null = null;
    if (request.promoCode) {
      const applied = await this.promos.applyPromo(
        request.promoCode,
        subtotal,
        userId,
      );
      if (applied.discount > 0) {
        discount = applied.discount;
        promoCode = normalizePromoCode(request.promoCode);
      }
    }

    let planApplied: AppliedPlan | null = null;
    if (deliveryType === 'STANDARD' && pricing.appliedPlan) {
      planApplied = pricing.appliedPlan;
    }

    const saved = await this.quotes.save(
      this.quotes.create({
        userId,
        deliveryType,
        stops,
        subtotal,
        discount,
        total: subtotal - discount,
        promoCode,
        etaMinutes: ETA_MINUTES[deliveryType],
        planApplied,
        expiresAt: new Date(Date.now() + QUOTE_TTL_MS),
      }),
    );
    return toQuoteResponse(saved);
  }

  /**
   * Uses up a quote for an order. Call inside the order's transaction: if the order fails, the
   * quote can be used again. 410 for someone else's, used or expired quote.
   */
  async take(quoteId: string, userId: string): Promise<Quote> {
    if (!isUUID(quoteId)) throw quoteExpired();
    const quote = await this.quotes.findOneBy({ id: quoteId, userId });
    if (!quote || quote.usedAt || quote.expiresAt.getTime() < Date.now()) {
      throw quoteExpired();
    }
    // Only one of two simultaneous orders from the same quote gets through.
    const { affected } = await this.quotes.update(
      { id: quote.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (affected !== 1) throw quoteExpired();
    return quote;
  }

  /** Housekeeping job: quotes are only needed for a few minutes. */
  async deleteOld(now = new Date()): Promise<number> {
    const { affected } = await this.quotes.delete({
      createdAt: LessThan(new Date(now.getTime() - QUOTE_KEEP_MS)),
    });
    return affected ?? 0;
  }

  private unprocessable(code: ErrorCode, message: string) {
    return new AppException(HttpStatus.UNPROCESSABLE_ENTITY, code, message);
  }
}
