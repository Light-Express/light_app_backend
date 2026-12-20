import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import type { OrderStatus, StopStatus } from '../../../domain';
import { OrderStop } from './order-stop.entity';
import { Order } from './order.entity';

/** The order's timeline, oldest first. Never edited. */
@Entity('order_events')
@Index('ix_order_events_order_created', ['orderId', 'createdAt'])
export class OrderEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  orderId: string;

  @ManyToOne(() => Order, (order) => order.events, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order?: Relation<Order>;

  @Column({ type: 'uuid', nullable: true })
  stopId: string | null;

  @ManyToOne(() => OrderStop, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'stop_id' })
  stop?: Relation<OrderStop>;

  @Column({ type: 'varchar', length: 24 })
  status: OrderStatus | StopStatus;

  @Column({ type: 'varchar', length: 120 })
  label: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
