import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, LessThanOrEqual, Repository } from 'typeorm';
import { runOnTransactionCommit, Transactional } from 'typeorm-transactional';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { formatNaira } from '../../common/money';
import {
  CREDIT_ACCOUNT,
  type CreditAccount,
} from '../../common/ports/credit-account.port';
import {
  type NotificationMessage,
  NOTIFIER,
  type Notifier,
} from '../../common/ports/notifier.port';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../../common/ports/payment-gateway.port';
import { EncryptionService } from '../../common/security/encryption.service';
import {
  EVENTS,
  type OrderActivatedEvent,
  type OrderStatus,
  type OrderStatusChangedEvent,
  type PaymentFailedEvent,
  type PaymentRefundedEvent,
  type PaymentSucceededEvent,
} from '../../domain';
import { PromosService } from '../promos/promos.service';
import { OrderEvent } from './entities/order-event.entity';
import { OrderStop } from './entities/order-stop.entity';
import { Order } from './entities/order.entity';
import { canTransition, isClosed } from './orders.rules';

const ABANDON_AFTER_MS = 30 * 60 * 1000;
const RELEASE_BEFORE_MS = 30 * 60 * 1000;

/** Extra columns to save with a status change, e.g. `cancelReason`. */
type OrderChanges = Partial<
  Pick<
    Order,
    | 'paymentStatus'
    | 'paymentMethod'
    | 'cancelReason'
    | 'creditReturned'
    | 'refundAmount'
    | 'etaMinutes'
    | 'riderId'
  >
>;

/**
 * Where an order's status changes. `transition` is the only code that writes `orders.status`:
 * riders, admin and jobs all go through it. Also reacts to payments.
 */
@Injectable()
export class OrderLifecycleService {
  private readonly logger = new Logger(OrderLifecycleService.name);

  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(OrderEvent)
    private readonly events: Repository<OrderEvent>,
    @InjectRepository(OrderStop) private readonly stops: Repository<OrderStop>,
    private readonly promos: PromosService,
    private readonly encryption: EncryptionService,
    private readonly emitter: EventEmitter2,
    @Optional()
    @Inject(PAYMENT_GATEWAY)
    private readonly payments: PaymentGateway | null,
    @Optional()
    @Inject(CREDIT_ACCOUNT)
    private readonly credit: CreditAccount | null,
    @Optional() @Inject(NOTIFIER) private readonly notifier: Notifier | null,
  ) {}

  /**
   * Moves an order to `to`, records `label` on its timeline and tells other modules once the
   * transaction commits. 409 if the move is not allowed or the order changed meanwhile.
   */
  @Transactional()
  async transition(
    order: Order,
    to: OrderStatus,
    label: string,
    changes: OrderChanges = {},
  ): Promise<Order> {
    const from = order.status;
    if (!canTransition(from, to)) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        `Order ${order.code} cannot go from ${from} to ${to}.`,
      );
    }
    const update: Partial<Order> = { ...changes, status: to };
    if (isClosed(to)) update.closedAt = new Date();
    if (to === 'SEARCHING_RIDER') {
      update.searchingSince = new Date();
      update.riderId = null;
    }

    // The status in the WHERE makes a simultaneous change (a payment and a cancel) lose cleanly.
    const { affected } = await this.orders.update(
      { id: order.id, status: from },
      update,
    );
    if (affected !== 1) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.CONFLICT,
        'This order just changed. Refresh and try again.',
      );
    }
    await this.events.insert({ orderId: order.id, status: to, label });

    const event: OrderStatusChangedEvent = {
      orderId: order.id,
      userId: order.userId,
      from,
      to,
      etaMinutes: update.etaMinutes ?? undefined,
      riderId: changes.riderId ?? order.riderId ?? undefined,
    };
    runOnTransactionCommit(() =>
      this.emitter.emit(EVENTS.orderStatusChanged, event),
    );
    return this.orders.merge(order, update);
  }

  /**
   * Paid, or nothing to pay: the order waits for its time (SCHEDULED) or riders start
   * searching. Recipients get their delivery codes now, not before payment.
   */
  @Transactional()
  async activate(order: Order, changes: OrderChanges = {}): Promise<Order> {
    const scheduled = order.scheduledFor !== null;
    const paid = (changes.paymentStatus ?? order.paymentStatus) === 'SUCCESS';
    const confirmed = paid ? 'Payment confirmed' : 'Order confirmed';
    const label = scheduled
      ? `${confirmed}. Delivery scheduled`
      : `${confirmed}. Finding a rider`;

    const activated = await this.transition(
      order,
      scheduled ? 'SCHEDULED' : 'SEARCHING_RIDER',
      label,
      changes,
    );

    const event: OrderActivatedEvent = {
      orderId: order.id,
      userId: order.userId,
      scheduledFor: order.scheduledFor?.toISOString() ?? null,
    };
    const drops = await this.stops.findBy({
      orderId: order.id,
      type: 'DROPOFF',
    });
    runOnTransactionCommit(() => {
      this.emitter.emit(EVENTS.orderActivated, event);
      void this.notify(order.userId, {
        type: paid ? 'PAYMENT' : 'ORDER',
        title: paid ? 'Payment received' : 'Order confirmed',
        body: paid
          ? `Payment of ${formatNaira(order.total)} received for order ${order.code}.`
          : `Order ${order.code} is confirmed.`,
        data: { orderId: order.id },
      });
      void this.sendDeliveryCodes(order.code, drops);
    });
    return activated;
  }

  @OnEvent(EVENTS.paymentSucceeded)
  async onPaymentSucceeded(event: PaymentSucceededEvent): Promise<void> {
    if (event.kind !== 'DELIVERY' || !event.orderId) return;
    await this.safely('payment.succeeded', () => this.paymentSucceeded(event));
  }

  @OnEvent(EVENTS.paymentFailed)
  async onPaymentFailed(event: PaymentFailedEvent): Promise<void> {
    if (event.kind !== 'DELIVERY' || !event.orderId) return;
    const orderId = event.orderId;
    await this.safely('payment.failed', async () => {
      // The order waits: the user can try again until it is abandoned.
      const result = await this.orders.update(
        { id: orderId, status: 'PENDING_PAYMENT', paymentStatus: 'INITIATED' },
        { paymentStatus: 'FAILED' },
      );
      if (!result.affected) return;
      await this.notify(event.userId, {
        type: 'PAYMENT',
        title: 'Payment failed',
        body: "Payment didn't go through. Tap to try again.",
        data: { orderId },
      });
    });
  }

  @OnEvent(EVENTS.paymentRefunded)
  async onPaymentRefunded(event: PaymentRefundedEvent): Promise<void> {
    if (!event.orderId) return;
    const orderId = event.orderId;
    await this.safely('payment.refunded', async () => {
      await this.orders.update(
        { id: orderId, paymentStatus: 'REFUND_PENDING' },
        { paymentStatus: 'REFUNDED' },
      );
    });
  }

  /** Job (every minute): unpaid orders are cancelled after 30 minutes. */
  async abandonUnpaid(now = new Date()): Promise<number> {
    const stale = await this.orders.findBy({
      status: 'PENDING_PAYMENT',
      paymentStatus: In(['INITIATED', 'FAILED']),
      createdAt: LessThan(new Date(now.getTime() - ABANDON_AFTER_MS)),
    });
    for (const order of stale) {
      await this.safely('abandon-unpaid-orders', () => this.abandon(order));
    }
    return stale.length;
  }

  /** Job (every minute): scheduled orders start the rider search 30 minutes before their time. */
  async releaseScheduled(now = new Date()): Promise<number> {
    const due = await this.orders.findBy({
      status: 'SCHEDULED',
      scheduledFor: LessThanOrEqual(
        new Date(now.getTime() + RELEASE_BEFORE_MS),
      ),
    });
    for (const order of due) {
      await this.safely('release-scheduled-orders', () =>
        this.transition(order, 'SEARCHING_RIDER', 'Finding a rider'),
      );
    }
    return due.length;
  }

  /** Card refunds go through payments; the order shows REFUND_PENDING until Paystack confirms. */
  requirePayments(): PaymentGateway {
    if (!this.payments) {
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.PAYMENTS_UNAVAILABLE,
        'Card payments are not available yet. Please try another payment method.',
      );
    }
    return this.payments;
  }

  /** Sends after the caller's transaction commits; a failed message never fails the order. */
  notifyAfterCommit(userId: string, message: NotificationMessage): void {
    runOnTransactionCommit(() => void this.notify(userId, message));
  }

  @Transactional()
  private async paymentSucceeded(event: PaymentSucceededEvent): Promise<void> {
    const order = await this.orders.findOneBy({ id: event.orderId });
    if (!order) {
      this.logger.warn(`Payment ${event.reference} is for an unknown order`);
      return;
    }
    if (order.status === 'PENDING_PAYMENT') {
      await this.activate(order, { paymentStatus: 'SUCCESS' });
      return;
    }
    // Paid after it was cancelled or abandoned: give the money back.
    if (order.status === 'CANCELLED' && order.refundAmount === null) {
      await this.orders.update(
        { id: order.id },
        { paymentStatus: 'REFUND_PENDING', refundAmount: event.amount },
      );
      await this.requirePayments().refund(order.id, event.amount);
      this.notifyAfterCommit(order.userId, {
        type: 'PAYMENT',
        title: 'Refund on the way',
        body: `Order ${order.code} was cancelled before your payment arrived, so ${formatNaira(event.amount)} is being refunded to your card.`,
        data: { orderId: order.id },
      });
    }
    // Anything else is a repeated webhook for an order that is already active.
  }

  @Transactional()
  private async abandon(order: Order): Promise<void> {
    await this.transition(order, 'CANCELLED', 'Payment not completed', {
      paymentStatus: 'ABANDONED',
      cancelReason: 'Payment not completed',
      creditReturned: order.creditUsed > 0 ? order.creditUsed : null,
    });
    if (order.creditUsed > 0 && this.credit) {
      await this.credit.release(order.userId, order.id, 0);
    }
    await this.promos.releaseForOrder(order.id);
  }

  /** Texts each recipient their delivery code. A failed SMS is logged, never thrown. */
  async sendDeliveryCodes(code: string, drops: OrderStop[]) {
    for (const drop of drops) {
      if (!drop.deliveryOtpEnc) continue;
      const otp = this.encryption.decrypt(drop.deliveryOtpEnc);
      await this.safely('delivery code SMS', async () => {
        if (!this.notifier) return;
        await this.notifier.sendSms(
          drop.contactPhone,
          `Light Express: a package is on its way to you (order ${code}). ` +
            `Give the rider this code only when you receive it: ${otp}`,
        );
      });
    }
  }

  private async notify(userId: string, message: NotificationMessage) {
    if (!this.notifier) return;
    await this.safely('notification', () =>
      this.notifier!.notify(userId, message),
    );
  }

  /** Background work logs its failures instead of crashing the request or the process. */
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
