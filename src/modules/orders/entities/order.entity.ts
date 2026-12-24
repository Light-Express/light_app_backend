import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  Unique,
  type Relation,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import type { DeliveryType, OrderStatus, PaymentStatus } from '../../../domain';
import { Promo } from '../../promos/entities/promo.entity';
import { User } from '../../users/entities/user.entity';
import type { PackageDetails } from '../orders.types';
import { OrderEvent } from './order-event.entity';
import { OrderRating } from './order-rating.entity';
import { OrderStop } from './order-stop.entity';

/** The package as stored; the photo URL is kept apart so it can be added later. */
export type StoredPackage = Omit<PackageDetails, 'photoUri'>;

/**
 * A delivery. `status` changes only through `OrdersService.transition`, which checks the state
 * machine and records an event.
 */
@Entity('orders')
@Unique('uq_orders_code', ['code'])
@Unique('uq_orders_tracking_token', ['trackingToken'])
@Index('ix_orders_user_created', ['userId', 'createdAt'])
@Index('ix_orders_status', ['status'])
@Check(
  'ck_orders_money',
  'subtotal >= 0 AND discount >= 0 AND total >= 0 AND credit_used >= 0',
)
export class Order extends BaseEntity {
  /** "LX-10293", from the `order_code_seq` sequence. */
  @Column({ type: 'varchar', length: 16 })
  code: string;

  @Column({ type: 'uuid' })
  userId: string;

  // RESTRICT: orders are payment records, so deleting a user must decide what happens to them.
  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'varchar', length: 24 })
  status: OrderStatus;

  @Column({ type: 'varchar', length: 8 })
  deliveryType: DeliveryType;

  @Column({ type: 'timestamptz', nullable: true })
  scheduledFor: Date | null;

  @Column({ type: 'jsonb' })
  package: StoredPackage;

  @Column({ type: 'varchar', length: 512, nullable: true })
  packagePhotoUrl: string | null;

  @Column({ type: 'int' })
  subtotal: number;

  @Column({ type: 'int' })
  discount: number;

  @Column({ type: 'int' })
  total: number;

  @Column({ type: 'varchar', length: 16 })
  paymentStatus: PaymentStatus;

  /** "Paystack", "Visa •••• 1234", "Light Credit", "Pay on delivery". */
  @Column({ type: 'varchar', length: 60, nullable: true })
  paymentMethod: string | null;

  /** Light Credit set aside for this order. */
  @Column({ type: 'int', default: 0 })
  creditUsed: number;

  /** Light Credit given back on cancellation. */
  @Column({ type: 'int', nullable: true })
  creditReturned: number | null;

  /** Naira being (or already) refunded to the card. */
  @Column({ type: 'int', nullable: true })
  refundAmount: number | null;

  /**
   * No foreign key: `riders` imports orders, so a relation here would make the modules depend on
   * each other. The riders module checks the rider exists before setting it.
   */
  @Column({ type: 'uuid', nullable: true })
  riderId: string | null;

  /** When the current rider search started; after 10 minutes the order goes UNASSIGNED. */
  @Column({ type: 'timestamptz', nullable: true })
  searchingSince: Date | null;

  @Column({ type: 'int', nullable: true })
  etaMinutes: number | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  cancelReason: string | null;

  /** For the public tracking link. */
  @Column({ type: 'varchar', length: 64 })
  trackingToken: string;

  @Column({ type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  appFeedback: string | null;

  @Column({ type: 'uuid', nullable: true })
  promoId: string | null;

  @ManyToOne(() => Promo, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'promo_id' })
  promo?: Promo;

  @OneToMany(() => OrderStop, (stop) => stop.order)
  stops?: Relation<OrderStop[]>;

  @OneToMany(() => OrderEvent, (event) => event.order)
  events?: Relation<OrderEvent[]>;

  @OneToOne(() => OrderRating, (rating) => rating.order)
  rating?: Relation<OrderRating> | null;
}
