import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, IsNull, Repository } from 'typeorm';
import { runOnTransactionCommit, Transactional } from 'typeorm-transactional';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { Env } from '../../config/env';
import type {
  OrderPaymentRequest,
  OrderPaymentStart,
  PaymentCheckout,
  PaymentGateway,
} from '../../common/ports/payment-gateway.port';
import {
  EVENTS,
  type PaymentFailedEvent,
  type PaymentPurpose,
  type PaymentRefundedEvent,
  type PaymentSucceededEvent,
} from '../../domain';
import { UsersService } from '../users/users.service';
import { CardsService } from './cards.service';
import { Payment } from './entities/payment.entity';
import {
  cardLabel,
  isSettled,
  newReference,
  outcomeOf,
  REVERSED_REASON,
  toKobo,
} from './payments.rules';
import {
  PaystackClient,
  type PaystackTransaction,
} from './paystack/paystack.port';

/** A payment that changed in a way other modules must hear about. */
export interface Settlement {
  payment: Payment;
  outcome: 'SUCCEEDED' | 'FAILED';
}

export interface StartPayment {
  userId: string;
  kind: PaymentPurpose;
  /** Naira. */
  amount: number;
  orderId?: string;
  planId?: string;
  saveCard?: boolean;
  /** Pay with this saved card; it is charged when the app calls verify. */
  cardId?: string;
}

const RECONCILE_FROM_MS = 2 * 60 * 1000;
const RECONCILE_TO_MS = 30 * 60 * 1000;

/**
 * The only code that takes or returns money. The client never marks anything paid: only a
 * Paystack result (verify, a saved-card charge or a signed webhook) does, through `settle`.
 */
@Injectable()
export class PaymentsService implements PaymentGateway {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    private readonly paystack: PaystackClient,
    private readonly cards: CardsService,
    private readonly users: UsersService,
    private readonly emitter: EventEmitter2,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** `SAVE_CARDS_ENABLED`: off for now, so no card is kept whatever the app asks. */
  private saveCardsEnabled(): boolean {
    return this.config.get('SAVE_CARDS_ENABLED', { infer: true });
  }

  /** Creates the payment and, for checkout, the Paystack session the app opens. */
  async start(input: StartPayment): Promise<PaymentCheckout> {
    const user = await this.users.getById(input.userId);
    const payment = await this.payments.save(
      this.payments.create({
        reference: newReference(input.kind),
        userId: input.userId,
        kind: input.kind,
        orderId: input.orderId ?? null,
        planId: input.planId ?? null,
        amount: input.amount,
        status: 'INITIATED',
        method: input.cardId ? 'SAVED_CARD' : 'CHECKOUT',
        saveCard: input.saveCard === true && this.saveCardsEnabled(),
        cardId: input.cardId ?? null,
      }),
    );
    const checkout: PaymentCheckout = {
      reference: payment.reference,
      amount: payment.amount,
      publicKey: this.paystack.publicKey,
    };
    if (input.cardId) return checkout;

    try {
      const session = await this.paystack.initialize({
        email: user.email,
        amountKobo: toKobo(payment.amount),
        reference: payment.reference,
        metadata: {
          kind: input.kind,
          orderId: input.orderId,
          planId: input.planId,
        },
      });
      checkout.accessCode = session.accessCode;
      checkout.authorizationUrl = session.authorizationUrl;
      return checkout;
    } catch (error) {
      this.logger.error(
        `Paystack initialize failed: ${(error as Error).message}`,
      );
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.PAYMENTS_UNAVAILABLE,
        "We couldn't start the payment. Please try again in a moment.",
      );
    }
  }

  /** `PaymentGateway` for orders. */
  async initiate(request: OrderPaymentRequest): Promise<OrderPaymentStart> {
    let methodLabel = 'Paystack';
    if (request.cardId) {
      const card = await this.cards.findOwned(request.userId, request.cardId);
      methodLabel = cardLabel(card.brand, card.last4);
    }
    const checkout = await this.start({
      userId: request.userId,
      kind: 'DELIVERY',
      amount: request.amount,
      orderId: request.orderId,
      saveCard: request.saveCard,
      cardId: request.cardId,
    });
    return { checkout, methodLabel };
  }

  /**
   * POST /payments/verify. Asks Paystack (or charges the saved card the first time) and settles.
   * Listeners (orders, subscriptions) have finished when this returns.
   */
  async verify(userId: string, reference: string): Promise<Payment> {
    const payment = await this.payments.findOneBy({ reference, userId });
    if (!payment) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.PAYMENT_NOT_FOUND,
        'We could not find that payment.',
      );
    }
    if (isSettled(payment.status)) return payment;

    let answer: PaystackTransaction | 'CARD_REMOVED';
    try {
      answer = await this.askPaystack(payment);
    } catch (error) {
      // Paystack unreachable: report where the payment is; the app lets the user try again.
      this.logger.warn(
        `Verifying ${reference} failed: ${(error as Error).message}`,
      );
      return payment;
    }
    const settlement =
      answer === 'CARD_REMOVED'
        ? await this.failUnsettled(reference, 'The saved card was removed')
        : await this.settle(reference, answer);
    await this.announce(settlement);
    return this.payments.findOneByOrFail({ id: payment.id });
  }

  /**
   * Applies Paystack's answer. Verify and webhooks both come here; the row lock makes them take
   * turns, so a payment is settled (and an order activated) once.
   */
  @Transactional()
  async settle(
    reference: string,
    transaction: PaystackTransaction,
  ): Promise<Settlement | null> {
    const payment = await this.payments.findOne({
      where: { reference },
      lock: { mode: 'pessimistic_write' },
    });
    if (!payment) {
      this.logger.warn(`Paystack result for unknown reference ${reference}`);
      return null;
    }
    if (isSettled(payment.status)) return null;

    payment.raw = transaction.raw;
    payment.paystackId = transaction.id || payment.paystackId;
    const outcome = outcomeOf(transaction.status);

    if (outcome === 'SUCCESS') {
      const expected = toKobo(payment.amount);
      if (
        transaction.amountKobo !== expected ||
        transaction.currency !== 'NGN'
      ) {
        this.logger.error(
          `Payment ${reference} paid ${transaction.amountKobo} ${transaction.currency}, expected ${expected} NGN. Needs review.`,
        );
        return this.fail(payment, 'Amount or currency did not match');
      }
      payment.status = 'SUCCESS';
      payment.paidAt = transaction.paidAt ?? new Date();
      payment.channel = transaction.channel;
      payment.failureReason = null;
      await this.payments.save(payment);
      if (
        payment.saveCard &&
        this.saveCardsEnabled() &&
        transaction.authorization
      ) {
        await this.cards.save(payment.userId, transaction.authorization);
      }
      return { payment, outcome: 'SUCCEEDED' };
    }

    if (outcome === 'FAILED') {
      const reason =
        transaction.status === 'reversed'
          ? REVERSED_REASON
          : 'Declined by Paystack';
      return this.fail(payment, reason);
    }

    // Left unpaid (or still in progress): it can still be paid with the same checkout.
    if (outcome === 'ABANDONED') payment.status = 'ABANDONED';
    await this.payments.save(payment);
    return null;
  }

  /** Tells other modules, after the change is saved. Waits for them to finish. */
  async announce(settlement: Settlement | null): Promise<void> {
    if (!settlement) return;
    const { payment } = settlement;
    if (settlement.outcome === 'SUCCEEDED') {
      const event: PaymentSucceededEvent = {
        reference: payment.reference,
        kind: payment.kind,
        userId: payment.userId,
        orderId: payment.orderId ?? undefined,
        planId: payment.planId ?? undefined,
        amount: payment.amount,
      };
      await this.emitter.emitAsync(EVENTS.paymentSucceeded, event);
      return;
    }
    const event: PaymentFailedEvent = {
      reference: payment.reference,
      kind: payment.kind,
      userId: payment.userId,
      orderId: payment.orderId ?? undefined,
      reversed: payment.failureReason === REVERSED_REASON,
    };
    await this.emitter.emitAsync(EVENTS.paymentFailed, event);
  }

  /**
   * `PaymentGateway` for orders: refunds part of an order's card payment. The order's change and
   * this record are saved together; Paystack is asked once they are committed.
   */
  @Transactional()
  async refund(orderId: string, amount: number): Promise<void> {
    const payment = await this.payments.findOne({
      where: {
        kind: 'DELIVERY',
        orderId,
        status: In(['SUCCESS', 'REFUND_PENDING']),
      },
      order: { createdAt: 'DESC' },
      lock: { mode: 'pessimistic_write' },
    });
    if (!payment) {
      throw new Error(`No paid payment to refund for order ${orderId}`);
    }
    payment.status = 'REFUND_PENDING';
    payment.refundedAmount = Math.min(
      payment.amount,
      payment.refundedAmount + amount,
    );
    await this.payments.save(payment);

    const reference = payment.reference;
    runOnTransactionCommit(() => {
      this.paystack.refund(reference, toKobo(amount)).catch((error: Error) => {
        // The payment shows REFUND_PENDING; support can retry it from the dashboard.
        this.logger.error(
          `Paystack refund for ${reference} failed: ${error.message}`,
        );
      });
    });
  }

  /** A `refund.processed` webhook: the money is back with the customer. */
  @Transactional()
  async markRefunded(reference: string): Promise<PaymentRefundedEvent | null> {
    const payment = await this.payments.findOne({
      where: { reference },
      lock: { mode: 'pessimistic_write' },
    });
    if (payment?.status !== 'REFUND_PENDING') return null;
    payment.status = 'REFUNDED';
    await this.payments.save(payment);
    return {
      reference,
      orderId: payment.orderId ?? undefined,
      amount: payment.refundedAmount,
    };
  }

  /**
   * Job (every 10 minutes): asks Paystack about checkouts left between 2 and 30 minutes, in case
   * the app never called verify and no webhook arrived.
   */
  async reconcile(now = new Date()): Promise<number> {
    const stale = await this.payments.find({
      where: {
        status: 'INITIATED',
        method: 'CHECKOUT',
        createdAt: Between(
          new Date(now.getTime() - RECONCILE_TO_MS),
          new Date(now.getTime() - RECONCILE_FROM_MS),
        ),
      },
    });
    for (const payment of stale) {
      try {
        const transaction = await this.paystack.verify(payment.reference);
        await this.announce(await this.settle(payment.reference, transaction));
      } catch (error) {
        this.logger.warn(
          `Reconciling ${payment.reference} failed: ${(error as Error).message}`,
        );
      }
    }
    return stale.length;
  }

  /** Checkout: ask Paystack. Saved card: charge it, once. */
  private async askPaystack(
    payment: Payment,
  ): Promise<PaystackTransaction | 'CARD_REMOVED'> {
    if (payment.method === 'CHECKOUT') {
      return this.paystack.verify(payment.reference);
    }

    // Only one request charges the card; any other asks Paystack how that charge went.
    const { affected } = await this.payments.update(
      { id: payment.id, chargeStartedAt: IsNull() },
      { chargeStartedAt: new Date() },
    );
    if (affected !== 1) return this.paystack.verify(payment.reference);

    if (!payment.cardId) return 'CARD_REMOVED';
    const card = await this.cards.findOptional(payment.userId, payment.cardId);
    if (!card) return 'CARD_REMOVED';
    const user = await this.users.getById(payment.userId);
    return this.paystack.chargeAuthorization({
      email: user.email,
      amountKobo: toKobo(payment.amount),
      reference: payment.reference,
      authorizationCode: this.cards.authorizationCode(card),
      metadata: {
        kind: payment.kind,
        orderId: payment.orderId ?? undefined,
        planId: payment.planId ?? undefined,
      },
    });
  }

  @Transactional()
  private async failUnsettled(
    reference: string,
    reason: string,
  ): Promise<Settlement | null> {
    const payment = await this.payments.findOne({
      where: { reference },
      lock: { mode: 'pessimistic_write' },
    });
    if (!payment || isSettled(payment.status)) return null;
    return this.fail(payment, reason);
  }

  /**
   * Marks the payment failed. Returns null when it had already failed, so `payment.failed` (and
   * the email it will trigger) goes out once however many times Paystack repeats the answer.
   * The row is locked by the caller, so two answers at once can't both see it unfailed.
   */
  private async fail(
    payment: Payment,
    reason: string,
  ): Promise<Settlement | null> {
    const alreadyFailed = payment.status === 'FAILED';
    payment.status = 'FAILED';
    payment.failureReason = reason;
    await this.payments.save(payment);
    if (alreadyFailed) return null;
    return { payment, outcome: 'FAILED' };
  }
}
