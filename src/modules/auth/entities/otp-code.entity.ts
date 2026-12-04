import { Column, Entity, Unique } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import type { OtpPurpose } from '../../../domain';

/**
 * One row per (email, purpose). Rows also exist for emails with no account (`userId` null),
 * so that cooldowns and locks behave the same and reveal nothing.
 */
@Entity('otp_codes')
@Unique('uq_otp_codes_email_purpose', ['email', 'purpose'])
export class OtpCode extends BaseEntity {
  /** Where the code is sent. For CHANGE_EMAIL this is the new address. */
  @Column({ type: 'varchar', length: 254 })
  email: string;

  @Column({ type: 'varchar', length: 16 })
  purpose: OtpPurpose;

  @Column({ type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ type: 'varchar', nullable: true })
  codeHash: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastSentAt: Date | null;

  /** Wrong guesses. Survives resends, otherwise resending would reset the limit. */
  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;
}
