import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  Unique,
  type Relation,
} from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import type { StopStatus, StopType } from '../../../domain';
import { Order } from './order.entity';

/** The pickup (sequence 0) and each drop (1, 2, … nearest first). */
@Entity('order_stops')
@Unique('uq_order_stops_sequence', ['orderId', 'sequence'])
export class OrderStop extends BaseEntity {
  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, (order) => order.stops, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order?: Relation<Order>;

  @Column({ type: 'varchar', length: 8 })
  type: StopType;

  @Column({ type: 'smallint' })
  sequence: number;

  @Column({ type: 'varchar', length: 300 })
  address: string;

  @Column({ type: 'double precision' })
  lat: number;

  @Column({ type: 'double precision' })
  lng: number;

  @Column({ type: 'double precision' })
  distanceFromPickupKm: number;

  /** Naira; 0 for the pickup. */
  @Column({ type: 'int' })
  price: number;

  @Column({ type: 'varchar', length: 80 })
  contactName: string;

  @Column({ type: 'varchar', length: 20 })
  contactPhone: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 12 })
  status: StopStatus;

  /** Drops only. Encrypted, so the sender can see it again; never sent to riders. */
  @Column({ type: 'varchar', length: 200, nullable: true })
  deliveryOtpEnc: string | null;

  /** Wrong delivery codes typed by the rider; at 5 the drop is locked until support unlocks it. */
  @Column({ type: 'smallint', default: 0 })
  otpAttempts: number;

  @Column({ type: 'varchar', length: 512, nullable: true })
  podPhotoUrl: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  receivedBy: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  failReason: string | null;
}
