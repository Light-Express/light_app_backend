import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { type FindOptionsWhere, In, IsNull, Repository } from 'typeorm';
import { runOnTransactionCommit, Transactional } from 'typeorm-transactional';
import { AppException } from '../../common/errors/app.exception';
import { isUniqueViolation } from '../../common/errors/postgres';
import { ErrorCode } from '../../common/errors/error-codes';
import { formatNaira } from '../../common/money';
import { pageWindow, toPage, type Page } from '../../common/pagination/page';
import {
  CREDIT_ACCOUNT,
  type CreditAccount,
} from '../../common/ports/credit-account.port';
import type { PaymentCheckout } from '../../common/ports/payment-gateway.port';
import { EncryptionService } from '../../common/security/encryption.service';
import { SecurityService } from '../../common/security/security.service';
import {
  EVENTS,
  ORDER_STATUSES,
  type OrderCreatedEvent,
  type OrderRatedEvent,
  type OrderStatus,
  type PaymentStatus,
} from '../../domain';
import { AppSettingsService } from '../app-config/app-settings.service';
import { PricingService } from '../pricing/pricing.service';
import { PromosService } from '../promos/promos.service';
import type {
  AppFeedbackDto,
  CreateOrderDto,
  ListOrdersQueryDto,
  OrderDropDto,
  RateOrderDto,
} from './dto/order.dto';
import { OrderEvent } from './entities/order-event.entity';
import { OrderRating } from './entities/order-rating.entity';
import { OrderStop } from './entities/order-stop.entity';
import { Order } from './entities/order.entity';
import type { Quote } from './entities/quote.entity';
import { OrderLifecycleService } from './order-lifecycle.service';
import { OrderViews } from './order-views.service';
import {
  cancelPolicy,
  ORDERS_PAGE_SIZE,
  ratingCheck,
  scheduleProblem,
  splitCancellation,
  statusesFor,
} from './orders.rules';
import type {
  CreateOrderResponse,
  OrderInvoiceLine,
  OrderResponse,
} from './orders.types';
import { quoteExpired, QuotesService } from './quotes.service';

const DELIVERY_OTP_DIGITS = 6;

/** Booked and not finished: the customer is still waiting for this delivery. */
const IN_PROGRESS: OrderStatus[] = [
  'SCHEDULED',
  'SEARCHING_RIDER',
  'UNASSIGNED',
  'RIDER_ASSIGNED',
  'AT_PICKUP',
  'IN_TRANSIT',
];

/** What the customer chose and what it means for the order before any money moves. */
interface PaymentPlan {
  method: CreateOrderDto['payment'];
  /** Light Credit to set aside. */
  credit: number;
  /** Left to pay by card. */
  card: number;
}

/**
 * The customer's orders. Every read is scoped by user: another user's order looks exactly like
 * a missing one (404). Status changes go through `OrderLifecycleService`.
 */
@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(OrderStop) private readonly stops: Repository<OrderStop>,
    @InjectRepository(OrderEvent)
    private readonly events: Repository<OrderEvent>,
    @InjectRepository(OrderRating)
    private readonly ratings: Repository<OrderRating>,
    private readonly quotes: QuotesService,
    private readonly lifecycle: OrderLifecycleService,
    private readonly views: OrderViews,
    private readonly pricing: PricingService,
    private readonly promos: PromosService,
    private readonly settings: AppSettingsService,
    private readonly security: SecurityService,
    private readonly encryption: EncryptionService,
    private readonly emitter: EventEmitter2,
    @Optional()
    @Inject(CREDIT_ACCOUNT)
    private readonly credit: CreditAccount | null,
  ) {}

  /**
   * POST /orders. One transaction: if anything fails, the quote, the credit hold and the promo
   * use are all given back.
   */
  @Transactional()
  async create(
    userId: string,
    input: CreateOrderDto,
    photo?: Express.Multer.File,
  ): Promise<CreateOrderResponse> {
    const quote = await this.quotes.take(input.quoteId, userId);
    this.assertSameDrops(quote, input.dropoffs);
    const scheduledFor = await this.checkSchedule(input.scheduledFor);
    const promoId = await this.checkPromo(quote, userId);
    const payment = await this.planPayment(userId, quote.total, input.payment);

    const order = await this.insertOrder(userId, quote, input, {
      scheduledFor,
      promoId,
    });
    if (promoId) {
      await this.promos.redeem({
        promoId,
        userId,
        orderId: order.id,
        discount: quote.discount,
      });
    }
    if (photo) {
      // File storage (module 12) is not built yet: the order goes ahead without the photo.
      this.logger.warn(
        `Package photo for ${order.code} was not stored (no storage yet)`,
      );
    }
    const created: OrderCreatedEvent = { orderId: order.id, userId };
    runOnTransactionCommit(() =>
      this.emitter.emit(EVENTS.orderCreated, created),
    );

    const result = await this.collectPayment(order, payment);
    return {
      order: await this.get(userId, order.id),
      payment: result.checkout,
      credit: result.credit,
    };
  }

  /** GET /orders: newest first, 10 a page. */
  async list(
    userId: string,
    query: ListOrdersQueryDto,
  ): Promise<Page<OrderResponse>> {
    const where: FindOptionsWhere<Order> = { userId };
    const statuses = statusesFor(query.tab, ORDER_STATUSES);
    if (statuses) where.status = In(statuses);

    const window = pageWindow(query.page, ORDERS_PAGE_SIZE);
    const rows = await this.orders.find({
      where,
      relations: { stops: true, events: true, rating: true },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: window.skip,
      take: window.take,
    });
    const page = toPage(rows, query.page, ORDERS_PAGE_SIZE);
    return {
      items: await this.views.many(page.items),
      page: page.page,
      hasMore: page.hasMore,
    };
  }

  /**
   * For the payment's invoice: each drop and its price, then any promo discount and Light Credit
   * as negative lines, so the lines add up to what was left to pay by card.
   */
  async invoiceDetails(
    orderId: string,
  ): Promise<{ code: string; lines: OrderInvoiceLine[] }> {
    const order = await this.orders.findOneOrFail({
      where: { id: orderId },
      relations: { stops: true, promo: true },
    });
    const drops = (order.stops ?? [])
      .filter((stop) => stop.type === 'DROPOFF')
      .sort((a, b) => a.sequence - b.sequence);
    const lines: OrderInvoiceLine[] = drops.map((stop) => ({
      description: `Drop ${stop.sequence}: ${stop.address} (${stop.distanceFromPickupKm.toFixed(1)} km)`,
      amount: stop.price,
    }));
    if (order.discount > 0) {
      const label = order.promo ? `Promo ${order.promo.code}` : 'Discount';
      lines.push({ description: label, amount: -order.discount });
    }
    if (order.creditUsed > 0) {
      lines.push({
        description: 'Paid with Light Credit',
        amount: -order.creditUsed,
      });
    }
    return { code: order.code, lines };
  }

  /** GET /orders/:id */
  async get(userId: string, orderId: string): Promise<OrderResponse> {
    return this.views.one(await this.findOwned(userId, orderId, true));
  }

  /** POST /orders/:id/cancel. Cancelling twice returns the cancelled order. */
  @Transactional()
  async cancel(
    userId: string,
    orderId: string,
    reason?: string,
  ): Promise<OrderResponse> {
    const order = await this.findOwned(userId, orderId);
    if (order.status === 'CANCELLED') return this.get(userId, orderId);

    const { cancellationFee } = await this.pricing.effectivePricing();
    const policy = cancelPolicy(order.status, cancellationFee);
    if (!policy.allowed) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CANCEL_NOT_ALLOWED,
        policy.reason,
      );
    }

    await this.cancelWithFee(order, {
      reason: reason?.trim() || null,
      fee: policy.fee,
      label: 'Order cancelled',
    });
    return this.get(userId, orderId);
  }

  /**
   * Cancels with `fee` kept out of what was paid for the order. With a fee, someone on a Light
   * plan gets the rest as Light Credit; otherwise card money is refunded to the card. The
   * customer's cancel and support's cancel both end here.
   */
  @Transactional()
  async cancelWithFee(
    order: Order,
    input: { reason: string | null; fee: number; label: string },
  ): Promise<void> {
    const paid = order.paymentStatus === 'SUCCESS';
    let onPlan = false;
    if (input.fee > 0 && this.credit) {
      onPlan = (await this.credit.balance(order.userId)) !== null;
    }
    const split = splitCancellation({
      fee: input.fee,
      total: order.total,
      creditUsed: order.creditUsed,
      cardPaid: paid,
      onPlan,
    });
    let paymentStatus: PaymentStatus = order.paymentStatus;
    let refundAmount: number | null = null;
    if (split.refund > 0) {
      paymentStatus = 'REFUND_PENDING';
      refundAmount = split.refund;
    }
    let creditReturned: number | null = null;
    if (order.creditUsed > 0 || split.cardToCredit > 0) {
      creditReturned = split.creditReturned;
    }

    await this.lifecycle.transition(order, 'CANCELLED', input.label, {
      cancelReason: input.reason,
      paymentStatus,
      refundAmount,
      creditReturned,
    });

    if (order.creditUsed > 0) {
      await this.requireCredit().release(
        order.userId,
        order.id,
        split.feeFromCredit,
      );
    }
    if (split.cardToCredit > 0) {
      await this.requireCredit().returnToCredit(
        order.userId,
        { id: order.id, code: order.code },
        split.cardToCredit,
      );
    }
    if (split.refund > 0) {
      await this.lifecycle.requirePayments().refund(order.id, split.refund);
    }
    if (!paid) await this.promos.releaseForOrder(order.id);

    this.lifecycle.notifyAfterCommit(order.userId, {
      type: 'PAYMENT',
      title: 'Order cancelled',
      body: this.cancelledMessage(order.code, creditReturned, split.refund),
      data: { orderId: order.id },
    });
  }

  /** POST /orders/:id/rating: once, within 7 days of completion. */
  @Transactional()
  async rate(userId: string, orderId: string, input: RateOrderDto) {
    const order = await this.findOwned(userId, orderId);
    if (await this.ratings.existsBy({ orderId: order.id })) {
      throw this.alreadyRated();
    }
    const check = ratingCheck(order, new Date());
    if (!check.ok && check.reason === 'WINDOW_CLOSED') {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.RATING_WINDOW_CLOSED,
        'Ratings close 7 days after delivery.',
      );
    }
    if (!check.ok || !order.riderId) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'You can rate a delivery once it is completed.',
      );
    }

    try {
      await this.ratings.insert({
        orderId: order.id,
        riderId: order.riderId,
        stars: input.stars,
        tags: input.tags ?? [],
        comment: input.comment?.trim() || null,
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw this.alreadyRated();
      throw error;
    }

    const rated: OrderRatedEvent = {
      orderId: order.id,
      riderId: order.riderId,
      stars: input.stars,
    };
    runOnTransactionCommit(() => this.emitter.emit(EVENTS.orderRated, rated));
    return { ok: true as const };
  }

  /** POST /orders/:id/app-feedback: once per order. */
  async sendAppFeedback(
    userId: string,
    orderId: string,
    input: AppFeedbackDto,
  ) {
    const order = await this.findOwned(userId, orderId);
    const { affected } = await this.orders.update(
      { id: order.id, appFeedback: IsNull() },
      { appFeedback: input.message },
    );
    if (affected !== 1) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.ALREADY_SENT,
        'You already sent feedback for this order.',
      );
    }
    return { ok: true as const };
  }

  /** For account deletion: a booked delivery that has not finished yet. */
  hasOrderInProgress(userId: string): Promise<boolean> {
    return this.orders.existsBy({ userId, status: In(IN_PROGRESS) });
  }

  // ───────────────────────────── Create steps ─────────────────────────────

  /** The order must be for exactly the drops that were priced. */
  private assertSameDrops(quote: Quote, dropoffs: OrderDropDto[]) {
    const quoted = new Set(quote.stops.map((stop) => stop.clientId));
    const sent = new Set(dropoffs.map((drop) => drop.clientId));
    const same =
      quoted.size === sent.size && [...sent].every((id) => quoted.has(id));
    if (!same) throw quoteExpired();
  }

  private async checkSchedule(value?: string | null): Promise<Date | null> {
    if (!value) return null;
    const date = new Date(value);
    const hours = await this.settings.get('operatingHours');
    const problem = scheduleProblem(date, hours, new Date());
    if (problem) {
      throw new AppException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCode.INVALID_SCHEDULE,
        problem,
      );
    }
    return date;
  }

  /** The quote's promo must still give the same discount (limits may have been reached since). */
  private async checkPromo(
    quote: Quote,
    userId: string,
  ): Promise<string | null> {
    if (!quote.promoCode) return null;
    const applied = await this.promos.applyPromo(
      quote.promoCode,
      quote.subtotal,
      userId,
    );
    if (applied.discount !== quote.discount || !applied.promoId) {
      throw quoteExpired();
    }
    return applied.promoId;
  }

  /** Checks the payment choice is possible before anything is written. */
  private async planPayment(
    userId: string,
    total: number,
    method: CreateOrderDto['payment'],
  ): Promise<PaymentPlan> {
    if (method.type === 'PAY_ON_DELIVERY') {
      const flags = await this.settings.get('featureFlags');
      if (!flags.payOnDelivery) {
        throw new AppException(
          HttpStatus.FORBIDDEN,
          ErrorCode.PAY_ON_DELIVERY_DISABLED,
          'Pay on delivery is not available.',
        );
      }
      return { method, credit: 0, card: 0 };
    }

    let credit = 0;
    if (method.type === 'CREDIT') {
      const balance = this.credit ? await this.credit.balance(userId) : null;
      if (balance === null) {
        throw new AppException(
          HttpStatus.FORBIDDEN,
          ErrorCode.NOT_SUBSCRIBED,
          'Light Credit is available to Light plan subscribers.',
        );
      }
      if (balance <= 0) {
        throw new AppException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          ErrorCode.INSUFFICIENT_CREDIT,
          'You have no Light Credit left.',
        );
      }
      credit = Math.min(balance, total);
    }

    const card = total - credit;
    if (card > 0) this.lifecycle.requirePayments();
    return { method, credit, card };
  }

  private async insertOrder(
    userId: string,
    quote: Quote,
    input: CreateOrderDto,
    extra: { scheduledFor: Date | null; promoId: string | null },
  ): Promise<Order> {
    const order = await this.orders.save(
      this.orders.create({
        code: await this.nextCode(),
        userId,
        status: 'PENDING_PAYMENT',
        deliveryType: quote.deliveryType,
        scheduledFor: extra.scheduledFor,
        package: {
          category: input.package.category,
          size: input.package.size,
          description: input.package.description,
          fragile: input.package.fragile,
          declaredValue: input.package.declaredValue,
        },
        packagePhotoUrl: null,
        subtotal: quote.subtotal,
        discount: quote.discount,
        total: quote.total,
        paymentStatus: 'INITIATED',
        paymentMethod: null,
        creditUsed: 0,
        etaMinutes: quote.etaMinutes,
        trackingToken: this.security.randomToken(),
        promoId: extra.promoId,
      }),
    );

    const dropsById = new Map(
      input.dropoffs.map((drop) => [drop.clientId, drop]),
    );
    const pickup = this.stops.create({
      orderId: order.id,
      type: 'PICKUP',
      sequence: 0,
      address: input.pickup.address,
      lat: input.pickup.lat,
      lng: input.pickup.lng,
      distanceFromPickupKm: 0,
      price: 0,
      contactName: input.pickup.contactName,
      contactPhone: input.pickup.contactPhone,
      notes: null,
      status: 'PENDING',
      deliveryOtpEnc: null,
    });
    // Positions and prices come from the quote; only addresses and contacts from the request.
    const drops = quote.stops.map((priced) => {
      const drop = dropsById.get(priced.clientId)!;
      return this.stops.create({
        orderId: order.id,
        type: 'DROPOFF',
        sequence: priced.sequence,
        address: drop.address,
        lat: drop.lat,
        lng: drop.lng,
        distanceFromPickupKm: priced.distanceKm,
        price: priced.price,
        contactName: drop.contactName,
        contactPhone: drop.contactPhone,
        notes: drop.notes || null,
        status: 'PENDING',
        deliveryOtpEnc: this.encryption.encrypt(
          this.security.numericCode(DELIVERY_OTP_DIGITS),
        ),
      });
    });
    await this.stops.save([pickup, ...drops]);
    await this.events.insert({
      orderId: order.id,
      status: 'PENDING_PAYMENT',
      label: 'Order placed',
    });
    return order;
  }

  /** Holds credit and starts the card payment; activates the order when nothing is left to pay. */
  private async collectPayment(
    order: Order,
    plan: PaymentPlan,
  ): Promise<{
    checkout: PaymentCheckout | null;
    credit?: { applied: number; remainder: number };
  }> {
    if (plan.method.type === 'PAY_ON_DELIVERY') {
      await this.lifecycle.activate(order, {
        paymentMethod: 'Pay on delivery',
      });
      return { checkout: null };
    }

    let credit: { applied: number; remainder: number } | undefined;
    let paymentMethod: string | null = null;
    if (plan.credit > 0) {
      await this.requireCredit().hold(
        order.userId,
        { id: order.id, code: order.code },
        plan.credit,
      );
      await this.orders.update({ id: order.id }, { creditUsed: plan.credit });
      order.creditUsed = plan.credit;
      credit = { applied: plan.credit, remainder: plan.card };
      paymentMethod =
        plan.card > 0 ? 'Light Credit + Paystack' : 'Light Credit';
    }

    // Fully covered by credit (or a 100% promo): the order starts right away.
    if (plan.card === 0) {
      await this.lifecycle.activate(order, {
        paymentStatus: 'SUCCESS',
        paymentMethod: paymentMethod ?? 'Promo',
      });
      return { checkout: null, credit };
    }

    const started = await this.lifecycle.requirePayments().initiate({
      userId: order.userId,
      orderId: order.id,
      amount: plan.card,
      saveCard: plan.method.saveCard,
      cardId:
        plan.method.type === 'SAVED_CARD' ? plan.method.cardId : undefined,
    });
    await this.orders.update(
      { id: order.id },
      { paymentMethod: paymentMethod ?? started.methodLabel },
    );
    return { checkout: started.checkout, credit };
  }

  /** "LX-10000", "LX-10001", … from a Postgres sequence, so codes never repeat. */
  private async nextCode(): Promise<string> {
    const [row] = (await this.orders.query(
      `SELECT nextval('order_code_seq') AS value`,
    )) as { value: string }[];
    return `LX-${row.value}`;
  }

  // ───────────────────────────── Helpers ─────────────────────────────

  private async findOwned(
    userId: string,
    orderId: string,
    withDetails = false,
  ): Promise<Order> {
    const order = isUUID(orderId)
      ? await this.orders.findOne({
          where: { id: orderId, userId },
          relations: withDetails
            ? { stops: true, events: true, rating: true }
            : undefined,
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

  private requireCredit(): CreditAccount {
    if (!this.credit) throw new Error('Light Credit is not available');
    return this.credit;
  }

  private cancelledMessage(
    code: string,
    creditReturned: number | null,
    refund: number,
  ): string {
    const parts = [`Order ${code} cancelled.`];
    if (creditReturned) {
      parts.push(
        `${formatNaira(creditReturned)} returned to your Light Credit.`,
      );
    }
    if (refund > 0) parts.push(`${formatNaira(refund)} refund started.`);
    return parts.join(' ');
  }

  private alreadyRated() {
    return new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.ALREADY_RATED,
      'You already rated this delivery.',
    );
  }
}
