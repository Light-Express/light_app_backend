import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToOne,
  Unique,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import {
  INVOICE_EMAIL_STATUSES,
  type InvoiceEmailStatus,
  PAYMENT_PURPOSES,
  type PaymentPurpose,
} from '../../../domain';
import { Order } from '../../orders/entities/order.entity';
import { User } from '../../users/entities/user.entity';
import { Payment } from './payment.entity';

/** One line on an invoice, copied when the invoice is issued. */
export interface InvoiceLine {
  description: string;
  /** Naira. */
  amount: number;
}

/**
 * The invoice for one successful payment, emailed to the customer. Names, email and lines are
 * copied when it is issued, so later profile or order edits never change it.
 */
@Entity('invoices')
@Unique('uq_invoices_invoice_number', ['invoiceNumber'])
@Index('ix_invoices_user_issued', ['userId', 'issuedAt'])
export class Invoice extends BaseEntity {
  /** "LX-INV-000123", numbered by the `invoice_number_seq` sequence. */
  @Column({ type: 'varchar', length: 20 })
  invoiceNumber: string;

  @Column({ type: 'uuid' })
  userId: string;

  // RESTRICT: invoices are money records, so deleting a user must decide what happens to them.
  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  /** At most one invoice per payment (the one-to-one adds the unique constraint). */
  @Column({ type: 'uuid' })
  paymentId: string;

  @OneToOne(() => Payment, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'payment_id' })
  payment?: Payment;

  /** Copied from the payment. */
  @Column({ type: 'enum', enum: PAYMENT_PURPOSES, enumName: 'payment_purpose' })
  type: PaymentPurpose;

  @Column({ type: 'uuid', nullable: true })
  orderId: string | null;

  @ManyToOne(() => Order, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'order_id' })
  order?: Order;

  /** Naira. */
  @Column({ type: 'int' })
  amount: number;

  @Column({ type: 'varchar', length: 3, default: 'NGN' })
  currency: string;

  @Column({ type: 'varchar', length: 120 })
  billedToName: string;

  @Column({ type: 'varchar', length: 254 })
  billedToEmail: string;

  @Column({ type: 'jsonb' })
  lineItems: InvoiceLine[];

  @Column({ type: 'timestamptz' })
  issuedAt: Date;

  @Column({
    type: 'enum',
    enum: INVOICE_EMAIL_STATUSES,
    enumName: 'invoice_email_status',
    default: 'QUEUED',
  })
  emailStatus: InvoiceEmailStatus;

  @Column({ type: 'timestamptz', nullable: true })
  emailedAt: Date | null;

  @Column({ type: 'smallint', default: 0 })
  emailAttempts: number;

  @Column({ type: 'varchar', length: 300, nullable: true })
  lastEmailError: string | null;
}
