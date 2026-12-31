import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { In, Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { estimatedDrivingKm } from '../../common/geo';
import { pageWindow, toPage, type Page } from '../../common/pagination/page';
import type {
  RiderDirectory,
  RiderFix,
  RiderView,
} from '../../common/ports/rider-directory.port';
import { SecurityService } from '../../common/security/security.service';
import {
  EVENTS,
  type Coordinates,
  type OrderRatedEvent,
  type RiderLocationEvent,
  type RiderStatus,
} from '../../domain';
import { currentDrop, etaMinutesFor } from '../orders/delivery.rules';
import { DeliveryService } from '../orders/delivery.service';
import type { Order } from '../orders/entities/order.entity';
import { UsersService } from '../users/users.service';
import type {
  CreateRiderDto,
  RiderLocationDto,
  SetRiderStatusDto,
} from './dto/rider.dto';
import { Rider } from './entities/rider.entity';
import type {
  LocationResponse,
  RiderAccountResponse,
  RiderStatusResponse,
} from './riders.types';

export function toRiderAccount(rider: Rider): RiderAccountResponse {
  return {
    id: rider.id,
    userId: rider.userId,
    name: rider.name,
    phone: rider.phone,
    photoUrl: rider.photoUrl,
    vehicle: rider.vehicle,
    plateNumber: rider.plateNumber,
    rating: rider.rating,
    ratingCount: rider.ratingCount,
    status: rider.status,
    location: locationOf(rider),
  };
}

function locationOf(rider: Rider): RiderFix | null {
  if (rider.lastLat === null || rider.lastLng === null || !rider.lastSeenAt) {
    return null;
  }
  const fix: RiderFix = {
    lat: rider.lastLat,
    lng: rider.lastLng,
    at: rider.lastSeenAt.toISOString(),
  };
  if (rider.lastHeading !== null) fix.heading = rider.lastHeading;
  return fix;
}

export const firstName = (rider: Rider) => rider.name.trim().split(/\s+/)[0];

/**
 * Rider profiles, status and location. Also `RIDER_DIRECTORY` for orders: who the rider on an
 * order is and where they are.
 */
@Injectable()
export class RidersService implements RiderDirectory {
  private readonly logger = new Logger(RidersService.name);

  constructor(
    @InjectRepository(Rider) private readonly riders: Repository<Rider>,
    private readonly users: UsersService,
    private readonly security: SecurityService,
    private readonly delivery: DeliveryService,
    private readonly emitter: EventEmitter2,
  ) {}

  /** The signed-in rider's profile; 403 for a RIDER account support has not set up. */
  async requireByUser(userId: string): Promise<Rider> {
    const rider = await this.riders.findOneBy({ userId });
    if (!rider) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.FORBIDDEN,
        'This account has no rider profile yet. Contact support.',
      );
    }
    return rider;
  }

  async findById(riderId: string): Promise<Rider> {
    const rider = isUUID(riderId)
      ? await this.riders.findOneBy({ id: riderId })
      : null;
    if (!rider) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Rider not found.',
      );
    }
    return rider;
  }

  /** `RiderDirectory` */
  async views(riderIds: string[]): Promise<Map<string, RiderView>> {
    const rows = riderIds.length
      ? await this.riders.findBy({ id: In(riderIds) })
      : [];
    const views = new Map<string, RiderView>();
    for (const rider of rows) {
      views.set(rider.id, {
        profile: {
          id: rider.id,
          name: rider.name,
          phone: rider.phone,
          photoUrl: rider.photoUrl,
          vehicle: rider.vehicle,
          plateNumber: rider.plateNumber,
          rating: rider.rating,
        },
        location: locationOf(rider),
      });
    }
    return views;
  }

  /** POST /rider/status. BUSY is set by dispatch; a busy rider cannot go offline. */
  async setStatus(
    userId: string,
    input: SetRiderStatusDto,
  ): Promise<RiderStatusResponse> {
    const rider = await this.requireByUser(userId);
    if (rider.status === 'BUSY') {
      if (input.status === 'OFFLINE') {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.RIDER_BUSY,
          'Finish your current delivery first.',
        );
      }
      return { status: 'BUSY' };
    }
    await this.riders.update(
      { id: rider.id, status: rider.status },
      { status: input.status },
    );
    return { status: input.status };
  }

  /**
   * POST /rider/location. On an order, the ETA to the next stop is updated and tracking is told
   * (`rider.location`).
   */
  async updateLocation(
    userId: string,
    input: RiderLocationDto,
    now = new Date(),
  ): Promise<LocationResponse> {
    const rider = await this.requireByUser(userId);
    await this.riders.update(
      { id: rider.id },
      {
        lastLat: input.lat,
        lastLng: input.lng,
        lastHeading: input.heading ?? null,
        lastSeenAt: now,
      },
    );

    const order = await this.delivery.activeOrderOf(rider.id);
    if (input.orderId && order?.id !== input.orderId) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.NO_ACTIVE_ORDER,
        'You are not on that order.',
      );
    }
    if (!order) return {};

    const etaMinutes = etaToNextStop(order, input);
    if (etaMinutes !== undefined && etaMinutes !== order.etaMinutes) {
      await this.delivery.setEta(order.id, etaMinutes);
    }
    const event: RiderLocationEvent = {
      orderId: order.id,
      lat: input.lat,
      lng: input.lng,
      heading: input.heading,
      at: now.toISOString(),
      etaMinutes,
    };
    this.emitter.emit(EVENTS.riderLocation, event);
    return { etaMinutes };
  }

  /** POST /admin/riders: the login (role RIDER, email trusted) and the profile together. */
  @Transactional()
  async create(input: CreateRiderDto): Promise<RiderAccountResponse> {
    const user = await this.users.create({
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      passwordHash: await this.security.hash(input.password),
      role: 'RIDER',
      emailVerifiedAt: new Date(),
    });
    const rider = await this.riders.save(
      this.riders.create({
        userId: user.id,
        name: input.fullName,
        phone: input.phone,
        vehicle: input.vehicle,
        plateNumber: input.plateNumber,
        status: 'OFFLINE',
      }),
    );
    return toRiderAccount(rider);
  }

  /** GET /admin/riders: online first, then by name. */
  async list(page: number): Promise<Page<RiderAccountResponse>> {
    const window = pageWindow(page);
    const rows = await this.riders
      .createQueryBuilder('rider')
      .orderBy(
        `CASE rider.status WHEN 'ONLINE' THEN 0 WHEN 'BUSY' THEN 1 ELSE 2 END`,
      )
      .addOrderBy('rider.name', 'ASC')
      .addOrderBy('rider.id', 'ASC')
      .skip(window.skip)
      .take(window.take)
      .getMany();
    const result = toPage(rows, page);
    return {
      items: result.items.map((rider) => toRiderAccount(rider)),
      page: result.page,
      hasMore: result.hasMore,
    };
  }

  /** Dispatch: ONLINE → BUSY. `false` if the rider is not free. */
  async takeForOrder(riderId: string, from: RiderStatus[]): Promise<boolean> {
    const { affected } = await this.riders.update(
      { id: riderId, status: In(from) },
      { status: 'BUSY' },
    );
    return affected === 1;
  }

  /** The order ended or the rider left it: back to taking orders. */
  async release(riderId: string): Promise<void> {
    await this.riders.update(
      { id: riderId, status: 'BUSY' },
      { status: 'ONLINE' },
    );
  }

  /** Each new rating moves the average; the first replaces the starting 5. */
  @OnEvent(EVENTS.orderRated)
  async onOrderRated(event: OrderRatedEvent): Promise<void> {
    try {
      await this.riders.query(
        `UPDATE riders
            SET rating = ROUND((rating * rating_count + $2) / (rating_count + 1), 2),
                rating_count = rating_count + 1
          WHERE id = $1`,
        [event.riderId, event.stars],
      );
    } catch (error) {
      this.logger.error(
        `Rating rider ${event.riderId} failed: ${(error as Error).message}`,
      );
    }
  }
}

/** Ride time to the pickup (before pickup) or the current drop (in transit). */
export function etaToNextStop(
  order: Order,
  from: Coordinates,
): number | undefined {
  const stops = order.stops ?? [];
  let target: Coordinates | null = null;
  if (order.status === 'RIDER_ASSIGNED') {
    target = stops.find((stop) => stop.type === 'PICKUP') ?? null;
  }
  if (order.status === 'IN_TRANSIT') {
    target = currentDrop(stops.filter((stop) => stop.type === 'DROPOFF'));
  }
  if (!target) return undefined;
  return etaMinutesFor(estimatedDrivingKm(from, target));
}

/** Ride time from where the rider was last seen to the pickup; `null` without a location. */
export function etaToPickup(order: Order, rider: Rider): number | null {
  const pickup = (order.stops ?? []).find((stop) => stop.type === 'PICKUP');
  if (!pickup || rider.lastLat === null || rider.lastLng === null) return null;
  const from = { lat: rider.lastLat, lng: rider.lastLng };
  return etaMinutesFor(estimatedDrivingKm(from, pickup));
}
