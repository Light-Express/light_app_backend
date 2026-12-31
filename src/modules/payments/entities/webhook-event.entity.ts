import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

/** Every webhook received, once: a repeated delivery hits the unique key and is skipped. */
@Entity('webhook_events')
@Unique('uq_webhook_events_provider_event', ['provider', 'eventId'])
export class WebhookEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 16 })
  provider: string;

  /** e.g. "charge.success:4099260516" (Paystack sends no event id of its own). */
  @Column({ type: 'varchar', length: 160 })
  eventId: string;

  @Column({ type: 'varchar', length: 60 })
  type: string;

  @CreateDateColumn({ type: 'timestamptz' })
  receivedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  processedAt: Date | null;
}
