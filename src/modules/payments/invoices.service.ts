import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import type { Queue } from 'bullmq';
import { Brackets, Repository } from 'typeorm';
import { isUniqueViolation } from '../../common/errors/postgres';
import { addJob } from '../../common/queues/add-job';
import { QUEUES } from '../../common/queues/queues';
import {
  EVENTS,
  type EmailGaveUpEvent,
  type EmailSentEvent,
  type PaymentFailedEvent,
  type PaymentSucceededEvent,
} from '../../domain';
import { EmailService } from '../email/email.service';
import { invoiceEmail } from '../email/templates/invoice.template';
import { paymentStatusEmail } from '../email/templates/payment-status.template';
import { OrdersService } from '../orders/orders.service';
import { UsersService } from '../users/users.service';
import { Invoice, type InvoiceLine } from './entities/invoice.entity';
import { Payment } from './entities/payment.entity';
import { invoiceNumber, paidWithLabel, PURPOSE_LABELS } from './payments.rules';

/** How long after a successful payment the invoice is made (20 s; 0 in tests). */
export const INVOICE_DELAY_MS = Symbol('INVOICE_DELAY_MS');

/** The job name on the `invoices` queue. */
export const ISSUE_INVOICE_JOB = 'issue';

export interface InvoiceJob {
  reference: string;
}

const INVOICE_TAG = 'invoice:';

/** A payment younger than this is left to its own delayed job. */
const SAFETY_NET_GRACE_MS = 5 * 60 * 1000;
/** An invoice email still not sent after this is queued again (retries take under 10 min). */
const STUCK_EMAIL_MS = 30 * 60 * 1000;
/** Payments handled per run, so a backlog can't flood the queues. */
const SAFETY_NET_BATCH = 100;

/**
 * Invoices and payment emails. A successful payment queues an `invoices` job 20 s later; the
 * worker makes the invoice once and hands its email to the `emails` queue. A failed or reversed
 * payment gets an email with its reference instead. An abandoned checkout gets nothing.
 */
@Injectable()
export class InvoicesService {
  private readonly logger = new Logger(InvoicesService.name);

  constructor(
    @InjectRepository(Invoice) private readonly invoices: Repository<Invoice>,
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    @InjectQueue(QUEUES.invoices) private readonly queue: Queue<InvoiceJob>,
    private readonly emails: EmailService,
    private readonly users: UsersService,
    private readonly orders: OrdersService,
    @Inject(INVOICE_DELAY_MS) private readonly delayMs: number,
  ) {}

  /** Queues the invoice. Never throws: a payment must not fail because Redis did. */
  @OnEvent(EVENTS.paymentSucceeded)
  async onPaymentSucceeded(event: PaymentSucceededEvent): Promise<void> {
    try {
      // The fixed id makes a second success announcement (verify, then the webhook) a no-op.
      await addJob(
        this.queue,
        ISSUE_INVOICE_JOB,
        { reference: event.reference },
        { delay: this.delayMs, jobId: `invoice-${event.reference}` },
      );
    } catch (error) {
      this.logger.error(
        `Could not queue the invoice for ${event.reference}: ${(error as Error).message}`,
      );
    }
  }

  /** Emails the customer the failure or reversal with its reference. Never throws. */
  @OnEvent(EVENTS.paymentFailed)
  async onPaymentFailed(event: PaymentFailedEvent): Promise<void> {
    try {
      const payment = await this.payments.findOneByOrFail({
        reference: event.reference,
      });
      const user = await this.users.getById(payment.userId);
      let orderCode: string | undefined;
      if (payment.orderId) {
        orderCode = (await this.orders.invoiceDetails(payment.orderId)).code;
      }
      const content = paymentStatusEmail({
        status: event.reversed ? 'REVERSED' : 'FAILED',
        firstName: user.fullName.split(' ')[0],
        amount: payment.amount,
        reference: payment.reference,
        purposeLabel: PURPOSE_LABELS[payment.kind],
        orderCode,
        at: new Date(),
        supportEmail: this.emails.supportEmail,
      });
      await this.emails.queue(user.email, content, {
        jobId: `payment-status-${payment.reference}`,
      });
    } catch (error) {
      this.logger.error(
        `Could not email the failure of ${event.reference}: ${(error as Error).message}`,
      );
    }
  }

  /**
   * The `invoices` worker. Safe to run twice: the invoice is made once (one per payment) and its
   * email queued once. Throws when the email can't be queued, so BullMQ retries.
   */
  async issueAndSend(reference: string): Promise<void> {
    const payment = await this.payments.findOneBy({ reference });
    if (payment?.status !== 'SUCCESS') {
      this.logger.warn(
        `No invoice for ${reference}: it is not a successful payment`,
      );
      return;
    }
    const invoice =
      (await this.invoices.findOneBy({ paymentId: payment.id })) ??
      (await this.issue(payment));
    if (invoice.emailStatus === 'SENT') return;

    let orderCode: string | undefined;
    if (invoice.orderId) {
      orderCode = (await this.orders.invoiceDetails(invoice.orderId)).code;
    }
    const content = invoiceEmail({
      invoiceNumber: invoice.invoiceNumber,
      issuedAt: invoice.issuedAt,
      paidAt: payment.paidAt ?? invoice.issuedAt,
      billedToName: invoice.billedToName,
      billedToEmail: invoice.billedToEmail,
      purposeLabel: PURPOSE_LABELS[invoice.type],
      reference: payment.reference,
      orderCode,
      lines: invoice.lineItems,
      total: invoice.amount,
      paidWith: paidWithLabel(payment.channel),
      supportEmail: this.emails.supportEmail,
    });
    const queued = await this.emails.queue(invoice.billedToEmail, content, {
      tag: `${INVOICE_TAG}${invoice.id}`,
      jobId: `invoice-email-${invoice.id}`,
    });
    if (!queued)
      throw new Error(`Could not queue invoice ${invoice.invoiceNumber}`);
  }

  /**
   * The safety net (every 10 minutes): queues the invoice again for successful payments made
   * since `since` that have no invoice, or whose invoice email is still unsent after 30 minutes
   * (a crash or a Redis outage lost the job). Returns how many it queued.
   */
  async queueMissing(since: Date, now = new Date()): Promise<number> {
    const rows = (await this.payments
      .createQueryBuilder('payment')
      .leftJoin(Invoice, 'invoice', 'invoice.payment_id = payment.id')
      .select('payment.reference', 'reference')
      .where('payment.status = :status', { status: 'SUCCESS' })
      .andWhere('payment.paid_at >= :since', { since })
      .andWhere('payment.paid_at <= :settled', {
        settled: new Date(now.getTime() - SAFETY_NET_GRACE_MS),
      })
      .andWhere(
        new Brackets((missing) => {
          missing
            .where('invoice.id IS NULL')
            .orWhere(
              "invoice.email_status = 'QUEUED' AND invoice.issued_at <= :stuck",
              { stuck: new Date(now.getTime() - STUCK_EMAIL_MS) },
            );
        }),
      )
      .orderBy('payment.paid_at', 'ASC')
      .limit(SAFETY_NET_BATCH)
      .getRawMany()) as { reference: string }[];

    let queued = 0;
    for (const { reference } of rows) {
      try {
        // Its own id per run: the original job may still sit in Redis as failed under
        // `invoice-<reference>`, and re-adding that id would do nothing. Running twice is safe.
        await addJob(
          this.queue,
          ISSUE_INVOICE_JOB,
          { reference },
          { jobId: `invoice-${reference}-net-${now.getTime()}` },
        );
        queued += 1;
      } catch (error) {
        this.logger.error(
          `Safety net could not queue the invoice for ${reference}: ${(error as Error).message}`,
        );
      }
    }
    if (queued > 0) this.logger.warn(`Safety net queued ${queued} invoice(s)`);
    return queued;
  }

  @OnEvent(EVENTS.emailSent)
  async onEmailSent(event: EmailSentEvent): Promise<void> {
    const id = invoiceIdOf(event.tag);
    if (!id) return;
    await this.invoices.update(id, {
      emailStatus: 'SENT',
      emailedAt: new Date(),
      emailAttempts: event.attempts,
      lastEmailError: null,
    });
  }

  @OnEvent(EVENTS.emailGaveUp)
  async onEmailGaveUp(event: EmailGaveUpEvent): Promise<void> {
    const id = invoiceIdOf(event.tag);
    if (!id) return;
    await this.invoices.update(id, {
      emailStatus: 'FAILED',
      emailAttempts: event.attempts,
      lastEmailError: event.error.slice(0, 300),
    });
  }

  /** Makes the invoice: numbered from the sequence, with a copy of who paid and for what. */
  private async issue(payment: Payment): Promise<Invoice> {
    const user = await this.users.getById(payment.userId);
    const label = PURPOSE_LABELS[payment.kind];
    let lines: InvoiceLine[] = [{ description: label, amount: payment.amount }];
    if (payment.orderId) {
      const details = await this.orders.invoiceDetails(payment.orderId);
      lines = details.lines;
      // Lines must add up to what Paystack took; if they don't, one honest line beats a wrong list.
      if (sum(lines) !== payment.amount) {
        lines = [
          { description: `${label} ${details.code}`, amount: payment.amount },
        ];
      }
    }

    const [{ next }] = (await this.invoices.query(
      `SELECT nextval('invoice_number_seq')::int AS next`,
    )) as { next: number }[];
    try {
      return await this.invoices.save(
        this.invoices.create({
          invoiceNumber: invoiceNumber(next),
          userId: payment.userId,
          paymentId: payment.id,
          type: payment.kind,
          orderId: payment.orderId,
          amount: payment.amount,
          currency: 'NGN',
          billedToName: user.fullName,
          billedToEmail: user.email,
          lineItems: lines,
          issuedAt: new Date(),
        }),
      );
    } catch (error) {
      // Another worker made it first (one invoice per payment): use theirs.
      if (isUniqueViolation(error)) {
        return this.invoices.findOneByOrFail({ paymentId: payment.id });
      }
      throw error;
    }
  }
}

const sum = (lines: InvoiceLine[]) =>
  lines.reduce((total, line) => total + line.amount, 0);

/** "invoice:<id>" → "<id>"; other tags are not ours. */
function invoiceIdOf(tag: string): string | null {
  return tag.startsWith(INVOICE_TAG) ? tag.slice(INVOICE_TAG.length) : null;
}
