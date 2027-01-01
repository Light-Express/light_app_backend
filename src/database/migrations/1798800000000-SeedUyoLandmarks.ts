import { MigrationInterface, QueryRunner } from 'typeorm';
import {
  SECRETARIAT_RENAME,
  UYO_LANDMARK_SEED,
  UYO_LANDMARK_UPDATES,
} from '../seeds/landmarks.seed';

/**
 * Adds the missing Uyo landmarks and updates coordinates of the ones that exist (matched by name,
 * ignoring case). Safe to re-run: existing rows are updated, never duplicated. Landmarks without
 * coordinates are not seeded (lat/lng are required): Ibom Hall keeps its current point.
 */
export class SeedUyoLandmarks1798800000000 implements MigrationInterface {
  name = 'SeedUyoLandmarks1798800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const l of UYO_LANDMARK_SEED) {
      const found: unknown[] = await queryRunner.query(
        `SELECT 1 FROM "landmarks" WHERE lower("name") = lower($1)`,
        [l.name],
      );
      if (found.length > 0) {
        await queryRunner.query(
          `UPDATE "landmarks" SET "lat" = $2, "lng" = $3, "updated_at" = now() WHERE lower("name") = lower($1)`,
          [l.name, l.lat, l.lng],
        );
      } else {
        await queryRunner.query(
          `INSERT INTO "landmarks" ("name", "aliases", "address", "lat", "lng", "category", "notes") VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [l.name, l.aliases, l.address, l.lat, l.lng, l.category, l.notes],
        );
      }
    }
    for (const u of UYO_LANDMARK_UPDATES) {
      await queryRunner.query(
        `UPDATE "landmarks" SET "lat" = $2, "lng" = $3, "notes" = $4, "updated_at" = now() WHERE lower("name") = lower($1)`,
        [u.name, u.lat, u.lng, u.note],
      );
    }
    const s = SECRETARIAT_RENAME;
    await queryRunner.query(
      `UPDATE "landmarks" SET "name" = $2, "aliases" = $3, "lat" = $4, "lng" = $5, "address" = 'Idongesit Nkanga Secretariat, Abak Road, Uyo', "verified_at" = now(), "notes" = 'Coordinates from OpenStreetMap.', "updated_at" = now() WHERE lower("name") = lower($1)`,
      [s.from, s.to, s.aliases, s.lat, s.lng],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "landmarks" WHERE "name" = ANY($1)`, [
      UYO_LANDMARK_SEED.map((l) => l.name),
    ]);
    for (const u of UYO_LANDMARK_UPDATES) {
      await queryRunner.query(
        `UPDATE "landmarks" SET "lat" = $2, "lng" = $3, "updated_at" = now() WHERE "name" = $1`,
        [u.name, u.previousLat, u.previousLng],
      );
    }
    const s = SECRETARIAT_RENAME;
    await queryRunner.query(
      `UPDATE "landmarks" SET "name" = $1, "lat" = $3, "lng" = $4, "verified_at" = NULL, "updated_at" = now() WHERE "name" = $2`,
      [s.from, s.to, s.previousLat, s.previousLng],
    );
  }
}
