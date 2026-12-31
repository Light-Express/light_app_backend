import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  Unique,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import {
  PAYMENT_PURPOSES,
  type PaymentPurpose,
  type PaymentStatus,
} from '../../../domain';
import { Order } from '../../orders/entities/order.entity';
import { User } from '../../users/entities/user.entity';
import type { ChargeMethod } from '../payments.types';
import { SavedCard } from './saved-card.entity';

/** One attempt to take money through Paystack. Only a verified Paystack result marks it paid. */
@Entity('payments')
@Unique('uq_payments_reference', ['reference'])
@Index('ix_payments_user_created', ['userId', 'createdAt'])
@Index('ix_payments_order', ['orderId'])
@Index('ix_payments_status_created', ['status', 'createdAt'])
@Check(
  'ck_payments_amounts',
  'amount > 0 AND refunded_amount >= 0 AND refunded_amount <= amount',
)
export class Payment extends BaseEntity {
  /** "LX-ORD-9F2C61A0B4D3E817": the id Paystack knows it by. */
  @Column({ type: 'varchar', length: 64 })
  reference: string;

  @Column({ type: 'uuid' })
  userId: string;

  // RESTRICT: payments are money records, so deleting a user must decide what happens to them.
  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  /** What the money is for: delivery, food order, subscription and so on. */
  @Column({ type: 'enum', enum: PAYMENT_PURPOSES, enumName: 'payment_purpose' })
  kind: PaymentPurpose;

  @Column({ type: 'uuid', nullable: true })
  orderId: string | null;

  @ManyToOne(() => Order, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'order_id' })
  order?: Order;

  /** The foreign key to `subscription_plans` is added with that table. */
  @Column({ type: 'uuid', nullable: true })
  planId: string | null;

  /** Naira. */
  @Column({ type: 'int' })
  amount: number;

  @Column({ type: 'varchar', length: 16 })
  status: PaymentStatus;

  /** Kept when the card row is removed (`cardId` becomes null), so verify knows not to ask about a checkout. */
  @Column({ type: 'varchar', length: 16 })
  method: ChargeMethod;

  /** Keep the card after a successful checkout. */
  @Column({ type: 'boolean', default: false })
  saveCard: boolean;

  /** The saved card for `SAVED_CARD`; null once that card is removed. */
  @Column({ type: 'uuid', nullable: true })
  cardId: string | null;

  @ManyToOne(() => SavedCard, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'card_id' })
  card?: SavedCard;

  /** Set once when a saved card is charged, so it is never charged twice. */
  @Column({ type: 'timestamptz', nullable: true })
  chargeStartedAt: Date | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  channel: string | null;

  /** Paystack's transaction id. */
  @Column({ type: 'varchar', length: 40, nullable: true })
  paystackId: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  /** Naira given back so far (partial refunds add up). */
  @Column({ type: 'int', default: 0 })
  refundedAmount: number;

  @Column({ type: 'varchar', length: 200, nullable: true })
  failureReason: string | null;

  /** Paystack's latest answer, for support. */
  @Column({ type: 'jsonb', nullable: true })
  raw: unknown;
}
