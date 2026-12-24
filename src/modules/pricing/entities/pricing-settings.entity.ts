import {
  Check,
  Column,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

/** The one row of delivery prices (id is always 1). Money is whole naira. */
@Entity('pricing_settings')
@Check('ck_pricing_settings_single_row', 'id = 1')
@Check('ck_pricing_settings_max_drops', 'max_drops BETWEEN 1 AND 50')
@Check(
  'ck_pricing_settings_prices',
  'cancellation_fee >= 0 AND standard_first_drop_price >= 0 AND standard_additional_drop_increment >= 0 AND express_first_drop_price >= 0 AND express_additional_drop_increment >= 0',
)
export class PricingSettings {
  @PrimaryColumn({ type: 'smallint', default: 1 })
  id: number;

  @Column({ type: 'int' })
  maxDrops: number;

  @Column({ type: 'int' })
  cancellationFee: number;

  @Column({ type: 'int' })
  standardFirstDropPrice: number;

  @Column({ type: 'int' })
  standardAdditionalDropIncrement: number;

  @Column({ type: 'varchar', length: 40, nullable: true })
  standardEtaPromise: string | null;

  @Column({ type: 'int' })
  expressFirstDropPrice: number;

  @Column({ type: 'int' })
  expressAdditionalDropIncrement: number;

  @Column({ type: 'varchar', length: 40, nullable: true })
  expressEtaPromise: string | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
