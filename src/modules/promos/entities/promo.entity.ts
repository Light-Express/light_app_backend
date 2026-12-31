import { Check, Column, Entity, Unique } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import type { PromoType } from '../promos.types';

/** Codes are stored trimmed and uppercased, so lookups are case-insensitive. */
export const normalizePromoCode = (code: string) => code.trim().toUpperCase();

@Entity('promos')
@Unique('uq_promos_code', ['code'])
@Check('ck_promos_value', `value > 0 AND (type <> 'PERCENT' OR value <= 100)`)
@Check('ck_promos_per_user_limit', 'per_user_limit >= 1')
export class Promo extends BaseEntity {
  @Column({
    type: 'varchar',
    length: 40,
    transformer: {
      to: (value: unknown) =>
        typeof value === 'string' ? normalizePromoCode(value) : value,
      from: (value: string) => value,
    },
  })
  code: string;

  @Column({ type: 'varchar', length: 8 })
  type: PromoType;

  /** Percent (1–100) for PERCENT, naira for FLAT. */
  @Column({ type: 'int' })
  value: number;

  /** Naira. */
  @Column({ type: 'int', nullable: true })
  minSubtotal: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  startsAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  expiresAt: Date | null;

  /** Redemptions allowed across all users; `null` is unlimited. */
  @Column({ type: 'int', nullable: true })
  maxRedemptions: number | null;

  @Column({ type: 'int', default: 1 })
  perUserLimit: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
