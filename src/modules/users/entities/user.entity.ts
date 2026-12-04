import { Column, DeleteDateColumn, Entity, Unique } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import type { ThemePref, UserRole } from '../../../domain';

@Entity('users')
@Unique('uq_users_email', ['email'])
export class User extends BaseEntity {
  @Column({ type: 'varchar', length: 120 })
  fullName: string;

  /** Stored trimmed and lowercased, which makes the unique constraint case-insensitive. */
  @Column({
    type: 'varchar',
    length: 254,
    transformer: {
      to: (value: unknown) =>
        typeof value === 'string' ? value.trim().toLowerCase() : value,
      from: (value: string) => value,
    },
  })
  email: string;

  /** +234XXXXXXXXXX */
  @Column({ type: 'varchar', length: 20 })
  phone: string;

  @Column({ type: 'varchar', select: false })
  passwordHash: string;

  @Column({ type: 'varchar', length: 16, default: 'CUSTOMER' })
  role: UserRole;

  @Column({ type: 'timestamptz', nullable: true })
  emailVerifiedAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  avatarUrl: string | null;

  @Column({ type: 'varchar', length: 8, default: 'system' })
  themePref: ThemePref;

  /** Set when deletion is requested; the account is erased after the 30-day grace period. */
  @Column({ type: 'timestamptz', nullable: true })
  deletionScheduledFor: Date | null;

  @Column({ type: 'varchar', length: 200, nullable: true, select: false })
  deletionReason: string | null;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deletedAt: Date | null;
}
