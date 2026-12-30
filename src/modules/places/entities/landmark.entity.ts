import { Check, Column, Entity, Index } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';

/**
 * A place people search for that map data often lacks (campuses, markets, plazas, junctions).
 * `lat`/`lng` are WGS84 decimal degrees of the entrance a rider drives to, not the middle of a
 * large site: give each gate or campus its own row. Edit rows in the database; the app picks
 * changes up within a few minutes.
 */
@Entity('landmarks')
@Index('ix_landmarks_active', ['isActive'])
@Check('ck_landmarks_lat', 'lat BETWEEN -90 AND 90')
@Check('ck_landmarks_lng', 'lng BETWEEN -180 AND 180')
export class Landmark extends BaseEntity {
  /** Shown as the result title, e.g. "University of Uyo (Town Campus)". */
  @Column({ type: 'varchar', length: 120 })
  name: string;

  /** Other names people type, e.g. "uniuyo". Matched like the name. */
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  aliases: string[];

  /** The address text saved on an order, e.g. "University of Uyo, Town Campus, Uyo". */
  @Column({ type: 'varchar', length: 200 })
  address: string;

  /** Latitude (about 5 in Uyo). */
  @Column({ type: 'double precision' })
  lat: number;

  /** Longitude (about 8 in Uyo). */
  @Column({ type: 'double precision' })
  lng: number;

  @Column({ type: 'varchar', length: 24, default: 'place' })
  category: string;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  /** When someone checked the coordinates on site. Empty = approximate, not yet verified. */
  @Column({ type: 'timestamptz', nullable: true })
  verifiedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;
}
