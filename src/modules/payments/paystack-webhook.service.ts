import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AppException } from '../../common/errors/app.exception';
import { isUniqueViolation } from '../../common/errors/postgres';
import { ErrorCode } from '../../common/errors/error-codes';
import { EVENTS, type PaymentRefundedEvent } from '../../domain';
import { WebhookEvent } from './entities/webhook-event.entity';
import { signatureMatches } from './payments.rules';
import { PaymentsService, type Settlement } from './payments.service';
import {
  toTransaction,
  type RawTransaction,
} from './paystack/paystack.mapping';
import { PaystackClient } from './paystack/paystack.port';

interface PaystackEvent {
  event?: string;
  data?: RawTransaction & {
    transaction_reference?: string;
    status?: string;
  };
}

/** What a stored event asks the app to tell other modules, once it is committed. */
type Announcement =
  | { kind: 'settlement'; settlement: Settlement | null }
  | { kind: 'refunded'; event: PaymentRefundedEvent | null }
  | { kind: 'none' };

/**
 * POST /webhooks/paystack. Paystack retries until it gets a 200, so each delivery is stored once
 * and handled once; a repeat is acknowledged and skipped.
 */
@Injectable()
export class PaystackWebhookService {
  private readonly logger = new Logger(PaystackWebhookService.name);

  constructor(
    @InjectRepository(WebhookEvent)
    private readonly events: Repository<WebhookEvent>,
    private readonly paystack: PaystackClient,
    private readonly payments: PaymentsService,
    private readonly emitter: EventEmitter2,
  ) {}

  async handle(rawBody: Buffer | undefined, signature?: string): Promise<void> {
    if (
      !rawBody ||
      !signatureMatches(this.paystack.signatureFor(rawBody), signature)
    ) {
      this.logger.warn('Rejected a Paystack webhook with a bad signature');
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.UNAUTHORIZED,
        'Invalid signature.',
      );
    }

    const payload = JSON.parse(rawBody.toString('utf8')) as PaystackEvent;
    const announcement = await this.store(payload);

    if (announcement.kind === 'settlement') {
      await this.payments.announce(announcement.settlement);
    }
    if (announcement.kind === 'refunded' && announcement.event) {
      await this.emitter.emitAsync(EVENTS.paymentRefunded, announcement.event);
    }
  }

  /** Records the delivery and applies it in one transaction: a failure lets Paystack retry. */
  @Transactional()
  private async store(payload: PaystackEvent): Promise<Announcement> {
    const type = payload.event ?? 'unknown';
    const data = payload.data ?? {};
    const id =
      data.id ?? data.reference ?? data.transaction_reference ?? 'none';
    const record = this.events.create({
      provider: 'paystack',
      eventId: `${type}:${String(id)}`,
      type,
    });
    try {
      await this.events.insert(record);
    } catch (error) {
      if (isUniqueViolation(error)) return { kind: 'none' };
      throw error;
    }

    const announcement = await this.apply(type, data);
    await this.events.update({ id: record.id }, { processedAt: new Date() });
    return announcement;
  }

  private async apply(
    type: string,
    data: NonNullable<PaystackEvent['data']>,
  ): Promise<Announcement> {
    switch (type) {
      case 'charge.success':
      case 'charge.failed': {
        if (!data.reference) return { kind: 'none' };
        const settlement = await this.payments.settle(
          data.reference,
          toTransaction(data),
        );
        return { kind: 'settlement', settlement };
      }
      case 'refund.processed': {
        if (!data.transaction_reference) return { kind: 'none' };
        const event = await this.payments.markRefunded(
          data.transaction_reference,
        );
        return { kind: 'refunded', event };
      }
      case 'refund.failed':
        // Stays REFUND_PENDING so it shows up for support to retry.
        this.logger.error(
          `Paystack could not refund ${data.transaction_reference ?? 'an unknown payment'}`,
        );
        return { kind: 'none' };
      default:
        return { kind: 'none' };
    }
  }
}
