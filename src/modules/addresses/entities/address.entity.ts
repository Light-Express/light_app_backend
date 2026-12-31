import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import type { AddressLabel } from '../../../domain';
import { User } from '../../users/entities/user.entity';

/**
 * A place the user saved (Home / Work / Other). Orders copy the address text and coordinates,
 * so deleting one never changes a past order.
 */
@Entity('addresses')
@Index('ix_addresses_user_created', ['userId', 'createdAt'])
export class Address extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'varchar', length: 8 })
  label: AddressLabel;

  /** Only kept when `label` is `Other`. */
  @Column({ type: 'varchar', length: 40, nullable: true })
  customLabel: string | null;

  /** For the rider: gate colour, floor, landmark. */
  @Column({ type: 'varchar', length: 200, nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 300 })
  address: string;

  @Column({ type: 'double precision' })
  lat: number;

  @Column({ type: 'double precision' })
  lng: number;

  /** Id from the places provider, when the place came from search. */
  @Column({ type: 'varchar', length: 512, nullable: true })
  placeId: string | null;
}
