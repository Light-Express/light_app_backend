import { Check, Column, Entity, Index, JoinColumn, OneToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import type { RiderStatus } from '../../../domain';
import { User } from '../../users/entities/user.entity';

/** Postgres returns `numeric` as a string. */
const decimal = {
  to: (value: number) => value,
  from: (value: string | null) => (value === null ? null : Number(value)),
};

/** A rider's profile, status and latest location. The login is the `users` row (role RIDER). */
@Entity('riders')
@Index('ix_riders_status_seen', ['status', 'lastSeenAt'])
@Check('ck_riders_rating', 'rating >= 1 AND rating <= 5 AND rating_count >= 0')
export class Rider extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  /** One profile per login; the one-to-one relation makes `user_id` unique. */
  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  /** As customers see it. */
  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 20 })
  phone: string;

  @Column({ type: 'varchar', length: 512, nullable: true })
  photoUrl: string | null;

  /** "Honda CG125" */
  @Column({ type: 'varchar', length: 60 })
  vehicle: string;

  @Column({ type: 'varchar', length: 20 })
  plateNumber: string;

  /** Average stars, 5 until the first rating. */
  @Column({
    type: 'numeric',
    precision: 3,
    scale: 2,
    default: 5,
    transformer: decimal,
  })
  rating: number;

  @Column({ type: 'int', default: 0 })
  ratingCount: number;

  @Column({ type: 'varchar', length: 8, default: 'OFFLINE' })
  status: RiderStatus;

  @Column({ type: 'double precision', nullable: true })
  lastLat: number | null;

  @Column({ type: 'double precision', nullable: true })
  lastLng: number | null;

  /** Degrees from north. */
  @Column({ type: 'double precision', nullable: true })
  lastHeading: number | null;

  /** When the latest location arrived. */
  @Column({ type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;
}
