import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { User } from '../../users/entities/user.entity';

/**
 * A card Paystack can charge again. Holds Paystack's authorization code (encrypted), never the
 * card number or CVV.
 */
@Entity('saved_cards')
@Unique('uq_saved_cards_user_signature', ['userId', 'signature'])
export class SavedCard extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  /** Encrypted with `EncryptionService`. */
  @Column({ type: 'varchar', length: 300 })
  authorizationCodeEnc: string;

  @Column({ type: 'varchar', length: 4 })
  last4: string;

  /** "Visa", "Mastercard", "Verve" */
  @Column({ type: 'varchar', length: 30 })
  brand: string;

  @Column({ type: 'varchar', length: 2 })
  expMonth: string;

  @Column({ type: 'varchar', length: 4 })
  expYear: string;

  /** Paystack's id for the physical card: the same card is saved once. */
  @Column({ type: 'varchar', length: 100 })
  signature: string;
}
