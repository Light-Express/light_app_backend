import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { AppException } from '../../../common/errors/app.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import type { RequestUser } from '../../../common/request-user';
import type { Env } from '../../../config/env';
import { EncryptionService } from '../../../common/security/encryption.service';
import type { Coordinates } from '../../../domain';
import { DeliveryService } from '../../orders/delivery.service';
import type { OrderStop } from '../../orders/entities/order-stop.entity';
import { UsersService } from '../../users/users.service';
import { DispatchService } from '../dispatch/dispatch.service';
import { RidersService } from '../riders.service';

/** Pause between simulated steps; tests set it to 0. */
export const SIMULATION_TICK_MS = Symbol('SIMULATION_TICK_MS');

const SIM_RIDER_EMAIL = 'simulated.rider@lightexpress.dev';
const MOVES_PER_LEG = 5;

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

const between = (from: Coordinates, to: Coordinates, part: number) => ({
  lat: from.lat + (to.lat - from.lat) * part,
  lng: from.lng + (to.lng - from.lng) * part,
});

/**
 * Development only: plays a rider through a real order (assign → pickup → every drop →
 * completed) so the customer app can be demoed without Light Rider. Uses the same services as
 * a real rider, so the app sees real statuses, locations and notifications.
 */
@Injectable()
export class SimulatorService {
  private readonly logger = new Logger(SimulatorService.name);

  constructor(
    private readonly riders: RidersService,
    private readonly dispatch: DispatchService,
    private readonly delivery: DeliveryService,
    private readonly users: UsersService,
    private readonly encryption: EncryptionService,
    private readonly config: ConfigService<Env, true>,
    @Optional()
    @Inject(SIMULATION_TICK_MS)
    private readonly tickMs: number = 1500,
  ) {}

  /** POST /dev/orders/:id/simulate. Returns at once; the ride plays in the background. */
  async start(
    user: RequestUser,
    orderId: string,
  ): Promise<{ riderId: string }> {
    // Off in production: the route answers like one that does not exist.
    if (this.config.get('NODE_ENV', { infer: true }) === 'production') {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Not found.',
      );
    }
    const order = await this.delivery.findById(orderId, true);
    if (user.role !== 'ADMIN' && order.userId !== user.id) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Order not found.',
      );
    }
    if (order.status !== 'SEARCHING_RIDER' && order.status !== 'UNASSIGNED') {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'Only an order waiting for a rider can be simulated.',
      );
    }
    const pickup = (order.stops ?? []).find((stop) => stop.type === 'PICKUP');
    if (!pickup) throw new Error(`Order ${order.code} has no pickup`);

    const riderUserId = await this.simRiderUser();
    const start = { lat: pickup.lat + 0.012, lng: pickup.lng - 0.009 };
    await this.riders.setStatus(riderUserId, { status: 'ONLINE' });
    await this.riders.updateLocation(riderUserId, start);
    const rider = await this.riders.requireByUser(riderUserId);
    try {
      await this.dispatch.assignByAdmin(order.id, rider.id);
    } catch (error) {
      if (error instanceof AppException && error.getStatus() === 409) {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.RIDER_BUSY,
          'The simulated rider is on another order. Try again when it finishes.',
        );
      }
      throw error;
    }

    void this.play(rider.id, riderUserId, order.id, start).catch(
      (error: Error) =>
        this.logger.warn(
          `Simulation of ${order.code} stopped: ${error.message}`,
        ),
    );
    return { riderId: rider.id };
  }

  private async play(
    riderId: string,
    riderUserId: string,
    orderId: string,
    start: Coordinates,
  ): Promise<void> {
    const order = await this.delivery.forRider(riderId, orderId);
    const stops = [...(order.stops ?? [])].sort(
      (a, b) => a.sequence - b.sequence,
    );
    const [pickup, ...drops] = stops;

    await this.ride(riderUserId, orderId, start, pickup);
    await this.delivery.arrivedAtPickup(riderId, orderId);
    await sleep(this.tickMs * 2);
    await this.delivery.pickedUp(riderId, orderId);

    let position: Coordinates = pickup;
    for (const drop of drops) {
      await this.ride(riderUserId, orderId, position, drop);
      position = drop;
      await this.delivery.arrivedAtDrop(riderId, orderId, drop.id);
      await sleep(this.tickMs * 2);
      await this.delivery.deliver(riderId, orderId, drop.id, {
        otp: this.codeOf(drop),
        receivedBy: drop.contactName,
      });
    }
  }

  /** Location updates along a straight line, as the rider app would send them. */
  private async ride(
    riderUserId: string,
    orderId: string,
    from: Coordinates,
    to: Coordinates,
  ): Promise<void> {
    for (let move = 1; move <= MOVES_PER_LEG; move += 1) {
      await sleep(this.tickMs);
      const point = between(from, to, move / MOVES_PER_LEG);
      await this.riders.updateLocation(riderUserId, {
        lat: point.lat,
        lng: point.lng,
        orderId,
      });
    }
  }

  private codeOf(drop: OrderStop): string {
    if (!drop.deliveryOtpEnc) throw new Error('Drop has no delivery code');
    return this.encryption.decrypt(drop.deliveryOtpEnc);
  }

  /** One simulated rider, created on first use. */
  private async simRiderUser(): Promise<string> {
    const existing = await this.users.findByEmail(SIM_RIDER_EMAIL);
    if (existing) return existing.id;
    const created = await this.riders.create({
      fullName: 'Sim Rider',
      email: SIM_RIDER_EMAIL,
      phone: '+2348000000001',
      password: `Sim-${randomBytes(12).toString('hex')}`,
      vehicle: 'Honda CG125',
      plateNumber: 'SIM-001',
    });
    return created.userId;
  }
}
