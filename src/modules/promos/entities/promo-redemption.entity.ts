import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';
import { Promo } from './promo.entity';

/**
 * One use of a promo. Written when an order is created (orders module) and deleted if that
 * order is cancelled before payment; validating a code never writes one.
 */
@Entity('promo_redemptions')
@Unique('uq_promo_redemptions_order', ['orderId'])
@Index('ix_promo_redemptions_promo_user', ['promoId', 'userId'])
export class PromoRedemption extends BaseEntity {
  @Column({ type: 'uuid' })
  promoId: string;

  @ManyToOne(() => Promo, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'promo_id' })
  promo?: Promo;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  /** The foreign key to `orders` is added with the orders table. */
  @Column({ type: 'uuid' })
  orderId: string;

  /** Naira taken off that order. */
  @Column({ type: 'int' })
  discount: number;
}
