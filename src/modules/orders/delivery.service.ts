import { HttpStatus, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { In, LessThan, Repository } from 'typeorm';
import { runOnTransactionCommit, Transactional } from 'typeorm-transactional';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { EncryptionService } from '../../common/security/encryption.service';
import {
  EVENTS,
  type OrderStatus,
  type OrderStopChangedEvent,
  type StopStatus,
} from '../../domain';
import {
  canMoveStop,
  currentDrop,
  deliveryOutcome,
  MAX_OTP_ATTEMPTS,
  otpMatches,
  RIDING_STATUSES,
} from './delivery.rules';
import { OrderEvent } from './entities/order-event.entity';
import { OrderStop } from './entities/order-stop.entity';
import { Order } from './entities/order.entity';
import { OrderLifecycleService } from './order-lifecycle.service';

export interface DeliveryProof {
  otp: string;
  receivedBy?: string;
  /**
   * The proof-of-delivery photo. The rider route requires it; it is not stored until file storage
   * exists. The dev simulator has none.
   */
  podPhoto?: Express.Multer.File;
}

/** What else changes on a stop with its status. */
interface StopChanges {
  receivedBy?: string | null;
  failReason?: string | null;
  completedAt?: Date | null;
}

/**
 * The rider's side of a delivery: assignment, pickup, each drop and the end of the order.
 * Riders and admin call it; the order's status still changes only through
 * `OrderLifecycleService.transition`. Every method checks the order is the rider's.
 */
@Injectable()
export class DeliveryService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(OrderStop) private readonly stops: Repository<OrderStop>,
    @InjectRepository(OrderEvent)
    private readonly events: Repository<OrderEvent>,
    private readonly lifecycle: OrderLifecycleService,
    private readonly encryption: EncryptionService,
    private readonly emitter: EventEmitter2,
  ) {}

  /** Orders waiting for a rider, Express first, then the longest waiting. */
  async waitingForRider(): Promise<Order[]> {
    const waiting = await this.orders.find({
      where: { status: In(['SEARCHING_RIDER', 'UNASSIGNED']) },
      relations: { stops: true },
      order: { searchingSince: 'ASC', createdAt: 'ASC' },
    });
    return waiting.sort((a, b) => {
      if (a.deliveryType === b.deliveryType) return 0;
      return a.deliveryType === 'EXPRESS' ? -1 : 1;
    });
  }

  /** Orders still SEARCHING_RIDER that started searching before `cutoff`. */
  async searchingSince(cutoff: Date): Promise<Order[]> {
    return this.orders.findBy({
      status: 'SEARCHING_RIDER',
      searchingSince: LessThan(cutoff),
    });
  }

  /** Any order, for dispatch and admin. 404 if missing. */
  async findById(orderId: string, withStops = false): Promise<Order> {
    const order = isUUID(orderId)
      ? await this.orders.findOne({
          where: { id: orderId },
          relations: withStops ? { stops: true } : undefined,
        })
      : null;
    if (!order) throw this.notFound();
    return order;
  }

  /** The order the rider is on (assigned, at pickup or in transit), or `null`. */
  async activeOrderOf(riderId: string): Promise<Order | null> {
    return this.orders.findOne({
      where: { riderId, status: In([...RIDING_STATUSES]) },
      relations: { stops: true },
      order: { createdAt: 'ASC' },
    });
  }

  /** The rider's order, with stops. Another rider's order looks missing. */
  async forRider(riderId: string, orderId: string): Promise<Order> {
    const order = isUUID(orderId)
      ? await this.orders.findOne({
          where: { id: orderId, riderId },
          relations: { stops: true },
        })
      : null;
    if (!order) throw this.notFound();
    return order;
  }

  /**
   * Gives a waiting order to a rider. Two riders accepting at once: the status-guarded update in
   * `transition` lets one win and the other gets 409.
   */
  @Transactional()
  async assign(
    order: Order,
    rider: { id: string; firstName: string },
    etaMinutes: number | null,
  ): Promise<Order> {
    if (order.status !== 'SEARCHING_RIDER' && order.status !== 'UNASSIGNED') {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.OFFER_UNAVAILABLE,
        'This order already has a rider or was cancelled.',
      );
    }
    const assigned = await this.lifecycle.transition(
      order,
      'RIDER_ASSIGNED',
      'Rider assigned',
      { riderId: rider.id, etaMinutes },
    );
    this.lifecycle.notifyAfterCommit(order.userId, {
      type: 'ORDER',
      title: 'Rider assigned',
      body: `${rider.firstName} is on the way to your pickup.`,
      data: { orderId: order.id },
    });
    return assigned;
  }

  /** POST /rider/orders/:id/arrived-pickup */
  @Transactional()
  async arrivedAtPickup(riderId: string, orderId: string): Promise<Order> {
    const order = await this.forRider(riderId, orderId);
    this.expectStatus(
      order,
      'RIDER_ASSIGNED',
      'You are not on the way to this pickup.',
    );
    await this.lifecycle.transition(
      order,
      'AT_PICKUP',
      'Rider arrived at pickup',
      {
        etaMinutes: null,
      },
    );
    return this.forRider(riderId, orderId);
  }

  /** POST /rider/orders/:id/picked-up: the first drop is next. */
  @Transactional()
  async pickedUp(riderId: string, orderId: string): Promise<Order> {
    const order = await this.forRider(riderId, orderId);
    this.expectStatus(order, 'AT_PICKUP', 'Arrive at the pickup first.');
    await this.lifecycle.transition(order, 'IN_TRANSIT', 'Package picked up');
    const first = currentDrop(this.dropsOf(order));
    if (first) {
      await this.moveStop(
        order,
        first,
        'EN_ROUTE',
        `Heading to drop ${first.sequence}`,
      );
    }
    this.lifecycle.notifyAfterCommit(order.userId, {
      type: 'ORDER',
      title: 'Package picked up',
      body: 'Your package is on its way.',
      data: { orderId: order.id },
    });
    return this.forRider(riderId, orderId);
  }

  /** POST /rider/orders/:id/stops/:stopId/arrived */
  @Transactional()
  async arrivedAtDrop(
    riderId: string,
    orderId: string,
    stopId: string,
  ): Promise<Order> {
    const { order, drop } = await this.currentDropOf(riderId, orderId, stopId);
    await this.moveStop(
      order,
      drop,
      'ARRIVED',
      `Rider arrived at drop ${drop.sequence}`,
    );
    return this.forRider(riderId, orderId);
  }

  /**
   * POST /rider/orders/:id/stops/:stopId/deliver. A wrong code is counted even though the request
   * fails, so this step is outside the delivery's transaction.
   */
  async deliver(
    riderId: string,
    orderId: string,
    stopId: string,
    proof: DeliveryProof,
  ): Promise<Order> {
    const { drop } = await this.currentDropOf(riderId, orderId, stopId);
    if (drop.status !== 'ARRIVED') {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'Mark the drop as arrived first.',
      );
    }
    if (drop.otpAttempts >= MAX_OTP_ATTEMPTS) throw this.otpLocked();

    const expected = drop.deliveryOtpEnc
      ? this.encryption.decrypt(drop.deliveryOtpEnc)
      : null;
    if (!expected || !otpMatches(expected, proof.otp)) {
      await this.stops.increment({ id: drop.id }, 'otpAttempts', 1);
      const left = MAX_OTP_ATTEMPTS - drop.otpAttempts - 1;
      if (left <= 0) throw this.otpLocked();
      throw new AppException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCode.INVALID_DELIVERY_OTP,
        `That code is wrong. ${left} ${left === 1 ? 'try' : 'tries'} left.`,
      );
    }
    return this.completeDrop(riderId, orderId, stopId, proof.receivedBy);
  }

  /** POST /rider/orders/:id/stops/:stopId/fail */
  @Transactional()
  async failDrop(
    riderId: string,
    orderId: string,
    stopId: string,
    reason: string,
  ): Promise<Order> {
    const { order, drop } = await this.currentDropOf(riderId, orderId, stopId);
    await this.moveStop(
      order,
      drop,
      'FAILED',
      `Drop ${drop.sequence} not delivered`,
      {
        failReason: reason.trim(),
        completedAt: new Date(),
      },
    );
    await this.afterDropClosed(order);
    return this.forRider(riderId, orderId);
  }

  /** POST /rider/orders/:id/stops/:stopId/return: a failed drop's package is back with the sender. */
  @Transactional()
  async returnDrop(
    riderId: string,
    orderId: string,
    stopId: string,
  ): Promise<Order> {
    const order = await this.forRider(riderId, orderId);
    const drop = this.dropsOf(order).find((stop) => stop.id === stopId);
    if (!drop) throw this.notFound('Stop not found.');
    await this.moveStop(
      order,
      drop,
      'RETURNED',
      `Drop ${drop.sequence} returned to sender`,
    );
    return this.forRider(riderId, orderId);
  }

  /** The rider's latest ETA to their next stop, while they are on the order. */
  async setEta(orderId: string, etaMinutes: number): Promise<void> {
    await this.orders.update(
      { id: orderId, status: In([...RIDING_STATUSES]) },
      { etaMinutes },
    );
  }

  /** Support: lets the rider try delivery codes again after 5 wrong ones. */
  async unlockDeliveryCode(orderId: string, stopId: string): Promise<void> {
    const order = await this.findById(orderId, true);
    const drop = this.dropsOf(order).find((stop) => stop.id === stopId);
    if (!drop) throw this.notFound('Stop not found.');
    await this.stops.update({ id: drop.id }, { otpAttempts: 0 });
  }

  @Transactional()
  private async completeDrop(
    riderId: string,
    orderId: string,
    stopId: string,
    receivedBy: string | undefined,
  ): Promise<Order> {
    const { order, drop } = await this.currentDropOf(riderId, orderId, stopId);
    await this.moveStop(
      order,
      drop,
      'DELIVERED',
      `Drop ${drop.sequence} delivered`,
      {
        receivedBy: receivedBy?.trim() || drop.contactName,
        completedAt: new Date(),
      },
    );
    this.lifecycle.notifyAfterCommit(order.userId, {
      type: 'ORDER',
      title: 'Delivered',
      body: `Drop ${drop.sequence} was delivered.`,
      data: { orderId: order.id },
    });
    await this.afterDropClosed(order);
    return this.forRider(riderId, orderId);
  }

  /** The next drop starts, or the order ends when none is left. */
  private async afterDropClosed(order: Order): Promise<void> {
    const drops = await this.stops.findBy({
      orderId: order.id,
      type: 'DROPOFF',
    });
    const next = currentDrop(drops);
    if (next?.status === 'PENDING') {
      await this.moveStop(
        order,
        next,
        'EN_ROUTE',
        `Heading to drop ${next.sequence}`,
      );
      return;
    }
    const outcome = deliveryOutcome(drops);
    if (!outcome) return;

    const complete = outcome === 'COMPLETED';
    await this.lifecycle.transition(
      order,
      outcome,
      complete
        ? 'All drops delivered'
        : 'Delivery finished. Some drops were not delivered',
      { etaMinutes: null },
    );
    this.lifecycle.notifyAfterCommit(order.userId, {
      type: 'ORDER',
      title: complete ? 'Order completed' : 'Order finished',
      body: complete
        ? `Order ${order.code} is complete. Rate your rider.`
        : `Order ${order.code} is finished, but some drops could not be delivered.`,
      data: { orderId: order.id },
    });
  }

  /** Moves a stop, records it on the timeline and tells tracking after commit. */
  private async moveStop(
    order: Order,
    stop: OrderStop,
    to: StopStatus,
    label: string,
    changes: StopChanges = {},
  ): Promise<void> {
    if (!canMoveStop(stop.status, to)) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        `Drop ${stop.sequence} cannot go from ${stop.status} to ${to}.`,
      );
    }
    const { affected } = await this.stops.update(
      { id: stop.id, status: stop.status },
      {
        status: to,
        receivedBy: changes.receivedBy,
        failReason: changes.failReason,
        completedAt: changes.completedAt,
      },
    );
    if (affected !== 1) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'This drop just changed. Refresh and try again.',
      );
    }
    await this.events.insert({
      orderId: order.id,
      stopId: stop.id,
      status: to,
      label,
    });

    const event: OrderStopChangedEvent = {
      orderId: order.id,
      userId: order.userId,
      stopId: stop.id,
      status: to,
      podPhotoUrl: stop.podPhotoUrl ?? undefined,
      receivedBy: changes.receivedBy ?? undefined,
      completedAt: changes.completedAt?.toISOString(),
    };
    runOnTransactionCommit(() =>
      this.emitter.emit(EVENTS.orderStopChanged, event),
    );
    stop.status = to;
  }

  /** The drop the rider is on; 409 when they try to skip ahead. */
  private async currentDropOf(
    riderId: string,
    orderId: string,
    stopId: string,
  ) {
    const order = await this.forRider(riderId, orderId);
    this.expectStatus(order, 'IN_TRANSIT', 'Pick up the package first.');
    const drops = this.dropsOf(order);
    if (!drops.some((stop) => stop.id === stopId)) {
      throw this.notFound('Stop not found.');
    }
    const drop = currentDrop(drops);
    if (!drop) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'Every drop on this order is finished.',
      );
    }
    if (drop.id !== stopId) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.STOP_OUT_OF_ORDER,
        `Deliver drop ${drop.sequence} first.`,
      );
    }
    return { order, drop };
  }

  private dropsOf(order: Order): OrderStop[] {
    return (order.stops ?? []).filter((stop) => stop.type === 'DROPOFF');
  }

  private expectStatus(order: Order, status: OrderStatus, message: string) {
    if (order.status !== status) {
      throw new AppException(HttpStatus.CONFLICT, ErrorCode.CONFLICT, message);
    }
  }

  private otpLocked() {
    return new AppException(
      HttpStatus.TOO_MANY_REQUESTS,
      ErrorCode.OTP_LOCKED,
      'Too many wrong codes. Call support to unlock this drop.',
    );
  }

  private notFound(message = 'Order not found.') {
    return new AppException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, message);
  }
}
