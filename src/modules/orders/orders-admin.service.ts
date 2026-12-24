import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { type FindOptionsWhere, Repository } from 'typeorm';
import { runOnTransactionCommit, Transactional } from 'typeorm-transactional';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { isInServiceArea } from '../../common/geo';
import { pageWindow, toPage, type Page } from '../../common/pagination/page';
import { AppSettingsService } from '../app-config/app-settings.service';
import type {
  AdminOrdersQueryDto,
  EditDropDto,
  SupportCancelDto,
} from './dto/delivery.dto';
import { OrderEvent } from './entities/order-event.entity';
import { OrderStop } from './entities/order-stop.entity';
import { Order } from './entities/order.entity';
import { OrderLifecycleService } from './order-lifecycle.service';
import { OrderViews } from './order-views.service';
import { isClosed } from './orders.rules';
import { OrdersService } from './orders.service';
import type { AdminOrderResponse } from './orders.types';

/** Support's view of every order (Light Admin, provisional). */
@Injectable()
export class OrdersAdminService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(OrderStop) private readonly stops: Repository<OrderStop>,
    @InjectRepository(OrderEvent)
    private readonly events: Repository<OrderEvent>,
    private readonly ordersService: OrdersService,
    private readonly lifecycle: OrderLifecycleService,
    private readonly views: OrderViews,
    private readonly settings: AppSettingsService,
  ) {}

  /** GET /admin/orders: newest first, 20 a page. */
  async list(query: AdminOrdersQueryDto): Promise<Page<AdminOrderResponse>> {
    const where: FindOptionsWhere<Order> = {};
    if (query.status) where.status = query.status;
    const window = pageWindow(query.page);
    const rows = await this.orders.find({
      where,
      relations: { stops: true, events: true, rating: true, user: true },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    const page = toPage(rows, query.page);
    return {
      items: await this.views.forAdmin(page.items),
      page: page.page,
      hasMore: page.hasMore,
    };
  }

  /** GET /admin/orders/:id */
  async get(orderId: string): Promise<AdminOrderResponse> {
    const [view] = await this.views.forAdmin([await this.find(orderId)]);
    return view;
  }

  /**
   * POST /admin/orders/:id/cancel: any order that is not finished, even in transit. `fee` is
   * what support decides to keep (default nothing).
   */
  @Transactional()
  async cancel(
    orderId: string,
    input: SupportCancelDto,
  ): Promise<AdminOrderResponse> {
    const order = await this.find(orderId);
    if (order.status === 'CANCELLED') return this.get(orderId);
    if (isClosed(order.status)) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CANCEL_NOT_ALLOWED,
        'This order is already finished.',
      );
    }
    await this.ordersService.cancelWithFee(order, {
      reason: input.reason,
      fee: Math.min(input.fee ?? 0, order.total),
      label: 'Cancelled by support',
    });
    return this.get(orderId);
  }

  /**
   * PATCH /admin/orders/:id/stops/:stopId: fixes a drop the customer got wrong (the app tells them
   * to contact support). Only drops the rider has not reached yet; prices stay as paid.
   */
  @Transactional()
  async editDrop(
    orderId: string,
    stopId: string,
    input: EditDropDto,
  ): Promise<AdminOrderResponse> {
    const order = await this.find(orderId);
    const drop = (order.stops ?? []).find(
      (stop) => stop.id === stopId && stop.type === 'DROPOFF',
    );
    if (!drop) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Stop not found.',
      );
    }
    if (
      isClosed(order.status) ||
      (drop.status !== 'PENDING' && drop.status !== 'EN_ROUTE')
    ) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'The rider has already reached or finished this drop.',
      );
    }

    const changes: Partial<OrderStop> = {};
    if (input.place) {
      const area = await this.settings.get('serviceArea');
      if (!isInServiceArea(input.place, area)) {
        throw new AppException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.OUT_OF_SERVICE_AREA,
          `We only deliver within ${area.name} for now.`,
        );
      }
      changes.address = input.place.address;
      changes.lat = input.place.lat;
      changes.lng = input.place.lng;
    }
    if (input.contactName !== undefined)
      changes.contactName = input.contactName;
    if (input.contactPhone !== undefined)
      changes.contactPhone = input.contactPhone;
    if (input.notes !== undefined) changes.notes = input.notes || null;
    if (Object.keys(changes).length === 0) return this.get(orderId);

    await this.stops.update({ id: drop.id }, changes);
    await this.events.insert({
      orderId: order.id,
      stopId: drop.id,
      status: drop.status,
      label: `Drop ${drop.sequence} details updated by support`,
    });

    // The recipient changed: the code goes to the new number (only once the order is paid).
    const newPhone = input.contactPhone;
    if (
      newPhone !== undefined &&
      newPhone !== drop.contactPhone &&
      order.status !== 'PENDING_PAYMENT'
    ) {
      drop.contactPhone = newPhone;
      runOnTransactionCommit(
        () => void this.lifecycle.sendDeliveryCodes(order.code, [drop]),
      );
    }
    return this.get(orderId);
  }

  private async find(orderId: string): Promise<Order> {
    const order = isUUID(orderId)
      ? await this.orders.findOne({
          where: { id: orderId },
          relations: { stops: true, events: true, rating: true, user: true },
        })
      : null;
    if (!order) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'Order not found.',
      );
    }
    return order;
  }
}
