import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { OfferStatus } from '../../../domain';
import { Order } from '../../orders/entities/order.entity';
import { Rider } from './rider.entity';

/**
 * One rider asked to take one order. At most one open offer per order and per rider (partial
 * unique indexes), so two offers never race for the same order or the same rider.
 */
@Entity('order_offers')
@Index('uq_order_offers_open_order', ['orderId'], {
  unique: true,
  where: `status = 'OFFERED'`,
})
@Index('uq_order_offers_open_rider', ['riderId'], {
  unique: true,
  where: `status = 'OFFERED'`,
})
@Index('ix_order_offers_order_round', ['orderId', 'round'])
export class OrderOffer {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order?: Order;

  @Column({ type: 'uuid' })
  riderId: string;

  @ManyToOne(() => Rider, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'rider_id' })
  rider?: Rider;

  @Column({ type: 'varchar', length: 10 })
  status: OfferStatus;

  /** Up to 5 offers make a round; then the order waits a minute and starts a new one. */
  @Column({ type: 'smallint' })
  round: number;

  @Column({ type: 'timestamptz' })
  offeredAt: Date;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  respondedAt: Date | null;
}
