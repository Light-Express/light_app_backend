import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { DeliveryType } from '../../../domain';
import type { AppliedPlan } from '../../pricing/pricing.types';
import { User } from '../../users/entities/user.entity';
import type { QuoteStopResponse } from '../orders.types';

/**
 * Prices given to one user for 10 minutes. An order is created from a quote and never from
 * prices the client sends; a quote is used once.
 */
@Entity('quotes')
@Index('ix_quotes_expires_at', ['expiresAt'])
export class Quote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'varchar', length: 8 })
  deliveryType: DeliveryType;

  /** Nearest first, keyed by the app's `clientId`. */
  @Column({ type: 'jsonb' })
  stops: QuoteStopResponse[];

  @Column({ type: 'int' })
  subtotal: number;

  @Column({ type: 'int' })
  discount: number;

  @Column({ type: 'int' })
  total: number;

  /** Normalised promo code, when one was sent. Checked again when the order is placed. */
  @Column({ type: 'varchar', length: 40, nullable: true })
  promoCode: string | null;

  @Column({ type: 'int', nullable: true })
  etaMinutes: number | null;

  /** Set when the prices are a Light plan's rates: `{ code, name }`. */
  @Column({ type: 'jsonb', nullable: true })
  planApplied: AppliedPlan | null;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
