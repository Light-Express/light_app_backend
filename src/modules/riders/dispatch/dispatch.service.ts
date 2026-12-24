import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { LessThanOrEqual, MoreThan, Repository } from 'typeorm';
import { runOnTransactionCommit, Transactional } from 'typeorm-transactional';
import { AppException } from '../../../common/errors/app.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import { isUniqueViolation } from '../../../common/errors/postgres';
import { haversineKm } from '../../../common/geo';
import { NOTIFIER, type Notifier } from '../../../common/ports/notifier.port';
import {
  EVENTS,
  type OrderStatusChangedEvent,
  type OrderUnassignedEvent,
} from '../../../domain';
import { AppSettingsService } from '../../app-config/app-settings.service';
import { isRiding } from '../../orders/delivery.rules';
import { DeliveryService } from '../../orders/delivery.service';
import { toRiderOrderResponse } from '../../orders/dto/delivery.response';
import type { Order } from '../../orders/entities/order.entity';
import { OrderLifecycleService } from '../../orders/order-lifecycle.service';
import type { RiderOrderResponse } from '../../orders/orders.types';
import { OrderOffer } from '../entities/order-offer.entity';
import { Rider } from '../entities/rider.entity';
import type { OfferResponse } from '../riders.types';
import { etaToPickup, firstName, RidersService } from '../riders.service';
import { AssignmentStrategy } from './assignment.port';
import type { RiderPosition } from './dispatch.rules';

/**
 * Finds a rider for each waiting order: one offer at a time, nearest first, Express before
 * Standard. With nobody after 10 minutes the order goes UNASSIGNED and admins are alerted; offers
 * keep going and an admin can assign by hand.
 */
@Injectable()
export class DispatchService {
  private readonly logger = new Logger(DispatchService.name);

  constructor(
    @InjectRepository(OrderOffer)
    private readonly offers: Repository<OrderOffer>,
    @InjectRepository(Rider) private readonly riderRows: Repository<Rider>,
    private readonly riders: RidersService,
    private readonly delivery: DeliveryService,
    private readonly lifecycle: OrderLifecycleService,
    private readonly settings: AppSettingsService,
    private readonly strategy: AssignmentStrategy,
    private readonly emitter: EventEmitter2,
    @Optional() @Inject(NOTIFIER) private readonly notifier: Notifier | null,
  ) {}

  /** Job (every 30 s): expire unanswered offers, mark slow orders UNASSIGNED, make new offers. */
  async runRound(now = new Date()): Promise<void> {
    await this.expireOverdue(now);
    await this.markUnassigned(now);
    for (const order of await this.delivery.waitingForRider()) {
      await this.safely(`dispatch ${order.code}`, () =>
        this.offerNext(order, now),
      );
    }
  }

  /** Asks the next rider to take `order`, unless an offer is open or nobody is free nearby. */
  async offerNext(order: Order, now = new Date()): Promise<OrderOffer | null> {
    if (order.status !== 'SEARCHING_RIDER' && order.status !== 'UNASSIGNED') {
      return null;
    }
    const pickup = (order.stops ?? []).find((stop) => stop.type === 'PICKUP');
    if (!pickup) return null;

    const settings = await this.settings.get('dispatch');
    const history = await this.offers.findBy({ orderId: order.id });
    const choice = this.strategy.next({
      pickup,
      freeRiders: await this.freeRiders(now, settings.freshLocationSeconds),
      offers: history,
      settings,
      now,
    });
    if (!choice) return null;

    let offer: OrderOffer;
    try {
      offer = await this.offers.save(
        this.offers.create({
          orderId: order.id,
          riderId: choice.riderId,
          status: 'OFFERED',
          round: choice.round,
          offeredAt: now,
          expiresAt: new Date(now.getTime() + settings.offerSeconds * 1000),
        }),
      );
    } catch (error) {
      // Another round offered this order or this rider at the same moment.
      if (isUniqueViolation(error)) return null;
      throw error;
    }
    await this.tellRider(offer, pickup.address, settings.offerSeconds);
    return offer;
  }

  /** GET /rider/offers */
  async openOffers(userId: string, now = new Date()): Promise<OfferResponse[]> {
    const rider = await this.riders.requireByUser(userId);
    const open = await this.offers.find({
      where: { riderId: rider.id, status: 'OFFERED', expiresAt: MoreThan(now) },
      relations: { order: { stops: true } },
      order: { offeredAt: 'ASC' },
    });
    return open.map((offer) => this.toOfferResponse(offer, rider));
  }

  /** POST /rider/offers/:id/accept. Two riders racing: one gets the order, the other 409. */
  @Transactional()
  async accept(
    userId: string,
    offerId: string,
    now = new Date(),
  ): Promise<RiderOrderResponse> {
    const rider = await this.riders.requireByUser(userId);
    const offer = await this.ownOffer(rider.id, offerId, true);
    if (offer.status !== 'OFFERED' || offer.expiresAt <= now) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.OFFER_UNAVAILABLE,
        'This request is no longer available.',
      );
    }
    if (!(await this.riders.takeForOrder(rider.id, ['ONLINE']))) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.RIDER_BUSY,
        rider.status === 'BUSY'
          ? 'Finish your current delivery first.'
          : 'Go online to take deliveries.',
      );
    }
    await this.offers.update(
      { id: offer.id },
      { status: 'ACCEPTED', respondedAt: now },
    );

    const order = await this.delivery.findById(offer.orderId, true);
    await this.delivery.assign(
      order,
      { id: rider.id, firstName: firstName(rider) },
      etaToPickup(order, rider),
    );
    return toRiderOrderResponse(
      await this.delivery.forRider(rider.id, order.id),
    );
  }

  /** POST /rider/offers/:id/decline: the next rider is asked straight away. */
  async decline(
    userId: string,
    offerId: string,
    now = new Date(),
  ): Promise<void> {
    const rider = await this.riders.requireByUser(userId);
    const offer = await this.ownOffer(rider.id, offerId);
    const { affected } = await this.offers.update(
      { id: offer.id, status: 'OFFERED' },
      { status: 'DECLINED', respondedAt: now },
    );
    if (affected !== 1) return;
    await this.safely('offer after decline', async () => {
      await this.offerNext(
        await this.delivery.findById(offer.orderId, true),
        now,
      );
    });
  }

  /** POST /admin/orders/:id/assign: any rider who is not on another order. */
  @Transactional()
  async assignByAdmin(orderId: string, riderId: string): Promise<void> {
    const rider = await this.riders.findById(riderId);
    if (!(await this.riders.takeForOrder(rider.id, ['ONLINE', 'OFFLINE']))) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.RIDER_BUSY,
        `${rider.name} is on another delivery.`,
      );
    }
    const order = await this.delivery.findById(orderId, true);
    await this.closeOpenOffers(order.id, new Date());
    await this.delivery.assign(
      order,
      { id: rider.id, firstName: firstName(rider) },
      etaToPickup(order, rider),
    );
  }

  /** Searching starts (paid, released from the schedule, or a rider left): ask someone now. Riders leaving an order are free again. */
  @OnEvent(EVENTS.orderStatusChanged)
  async onOrderStatusChanged(event: OrderStatusChangedEvent): Promise<void> {
    await this.safely('order.status_changed', async () => {
      if (isRiding(event.from) && !isRiding(event.to) && event.riderId) {
        await this.riders.release(event.riderId);
      }
      if (event.to === 'CANCELLED' || event.to === 'RIDER_ASSIGNED') {
        await this.closeOpenOffers(event.orderId, new Date());
      }
      if (event.to === 'SEARCHING_RIDER') {
        await this.offerNext(await this.delivery.findById(event.orderId, true));
      }
    });
  }

  /** Offers nobody answered in time. */
  private async expireOverdue(now: Date): Promise<void> {
    await this.offers.update(
      { status: 'OFFERED', expiresAt: LessThanOrEqual(now) },
      { status: 'EXPIRED', respondedAt: now },
    );
  }

  private async closeOpenOffers(orderId: string, now: Date): Promise<void> {
    await this.offers.update(
      { orderId, status: 'OFFERED' },
      { status: 'EXPIRED', respondedAt: now },
    );
  }

  /** Still SEARCHING_RIDER after 10 minutes: UNASSIGNED, and admins are alerted. */
  private async markUnassigned(now: Date): Promise<void> {
    const { unassignedAfterMinutes } = await this.settings.get('dispatch');
    const cutoff = new Date(now.getTime() - unassignedAfterMinutes * 60 * 1000);
    for (const order of await this.delivery.searchingSince(cutoff)) {
      await this.safely(`unassign ${order.code}`, () => this.unassign(order));
    }
  }

  @Transactional()
  private async unassign(order: Order): Promise<void> {
    await this.lifecycle.transition(
      order,
      'UNASSIGNED',
      'Waiting for a rider to be assigned',
    );
    const event: OrderUnassignedEvent = { orderId: order.id, code: order.code };
    runOnTransactionCommit(() => {
      this.logger.warn(
        `No rider took order ${order.code}: an admin needs to assign one`,
      );
      this.emitter.emit(EVENTS.orderUnassigned, event);
    });
  }

  /** Online, seen recently, with a location, and not considering another order. */
  private async freeRiders(
    now: Date,
    freshSeconds: number,
  ): Promise<RiderPosition[]> {
    const seenSince = new Date(now.getTime() - freshSeconds * 1000);
    const rows = await this.riderRows
      .createQueryBuilder('rider')
      .where('rider.status = :status', { status: 'ONLINE' })
      .andWhere('rider.last_seen_at >= :seenSince', { seenSince })
      .andWhere('rider.last_lat IS NOT NULL AND rider.last_lng IS NOT NULL')
      .andWhere(
        `NOT EXISTS (SELECT 1 FROM order_offers o
                      WHERE o.rider_id = rider.id AND o.status = 'OFFERED' AND o.expires_at > :now)`,
        { now },
      )
      .getMany();
    const positions: RiderPosition[] = [];
    for (const rider of rows) {
      if (rider.lastLat !== null && rider.lastLng !== null) {
        positions.push({
          id: rider.id,
          lat: rider.lastLat,
          lng: rider.lastLng,
        });
      }
    }
    return positions;
  }

  private async ownOffer(
    riderId: string,
    offerId: string,
    lock = false,
  ): Promise<OrderOffer> {
    const offer = isUUID(offerId)
      ? await this.offers.findOne({
          where: { id: offerId, riderId },
          lock: lock ? { mode: 'pessimistic_write' } : undefined,
        })
      : null;
    if (!offer) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Request not found.',
      );
    }
    return offer;
  }

  private async tellRider(
    offer: OrderOffer,
    pickupAddress: string,
    seconds: number,
  ) {
    if (!this.notifier) return;
    const rider = await this.riderRows.findOneBy({ id: offer.riderId });
    if (!rider) return;
    await this.safely('offer notification', () =>
      this.notifier!.notify(rider.userId, {
        type: 'ORDER',
        title: 'New delivery request',
        body: `Pickup at ${pickupAddress}. Accept within ${seconds} seconds.`,
        data: { orderId: offer.orderId, offerId: offer.id },
      }),
    );
  }

  private toOfferResponse(offer: OrderOffer, rider: Rider): OfferResponse {
    const stops = offer.order?.stops ?? [];
    const pickup = stops.find((stop) => stop.type === 'PICKUP');
    let distanceKm: number | null = null;
    if (pickup && rider.lastLat !== null && rider.lastLng !== null) {
      const km = haversineKm(
        { lat: rider.lastLat, lng: rider.lastLng },
        pickup,
      );
      distanceKm = Math.round(km * 10) / 10;
    }
    return {
      id: offer.id,
      orderId: offer.orderId,
      code: offer.order?.code ?? '',
      deliveryType: offer.order?.deliveryType ?? 'STANDARD',
      pickup: {
        address: pickup?.address ?? '',
        lat: pickup?.lat ?? 0,
        lng: pickup?.lng ?? 0,
      },
      drops: stops.filter((stop) => stop.type === 'DROPOFF').length,
      distanceKm,
      expiresAt: offer.expiresAt.toISOString(),
    };
  }

  /** Background work logs its failures instead of failing the caller. */
  private async safely(what: string, work: () => Promise<unknown>) {
    try {
      await work();
    } catch (error) {
      this.logger.error(
        `${what} failed: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }
}
