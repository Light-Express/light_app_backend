import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  RIDER_DIRECTORY,
  type RiderDirectory,
  type RiderView,
} from '../../common/ports/rider-directory.port';
import { EncryptionService } from '../../common/security/encryption.service';
import { toAdminOrderResponse } from './dto/delivery.response';
import { toOrderResponse } from './dto/order.response';
import { isRiding } from './delivery.rules';
import type { Order } from './entities/order.entity';
import type { AdminOrderResponse, OrderResponse } from './orders.types';

/**
 * Builds order responses with their rider. The rider's phone and location are shown only while
 * the rider is on the order; afterwards the customer still sees who delivered it (for rating).
 */
@Injectable()
export class OrderViews {
  constructor(
    private readonly encryption: EncryptionService,
    @Optional()
    @Inject(RIDER_DIRECTORY)
    private readonly riders: RiderDirectory | null,
  ) {}

  /** Expects `stops`, `events` and `rating` to be loaded. */
  async one(order: Order): Promise<OrderResponse> {
    const [view] = await this.many([order]);
    return view;
  }

  async many(orders: Order[]): Promise<OrderResponse[]> {
    const riders = await this.ridersOf(orders);
    return orders.map((order) => this.build(order, riders));
  }

  /** Also expects `user` to be loaded. */
  async forAdmin(orders: Order[]): Promise<AdminOrderResponse[]> {
    const views = await this.many(orders);
    return orders.map((order, index) =>
      toAdminOrderResponse(order, views[index]),
    );
  }

  private build(order: Order, riders: Map<string, RiderView>): OrderResponse {
    const found = order.riderId ? riders.get(order.riderId) : undefined;
    let rider: RiderView | null = null;
    if (found) {
      const riding = isRiding(order.status);
      rider = {
        profile: {
          id: found.profile.id,
          name: found.profile.name,
          phone: riding ? found.profile.phone : '',
          photoUrl: found.profile.photoUrl,
          vehicle: found.profile.vehicle,
          plateNumber: found.profile.plateNumber,
          rating: found.profile.rating,
        },
        location: riding ? found.location : null,
      };
    }
    return toOrderResponse(
      order,
      (stored) => this.encryption.decrypt(stored),
      rider,
    );
  }

  private async ridersOf(orders: Order[]): Promise<Map<string, RiderView>> {
    const ids = new Set<string>();
    for (const order of orders) {
      if (order.riderId) ids.add(order.riderId);
    }
    if (!this.riders || ids.size === 0) return new Map();
    return this.riders.views([...ids]);
  }
}
