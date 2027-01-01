import { MigrationInterface, QueryRunner } from 'typeorm';

/** Landmarks that share the coordinates of a neighbour (confirmed by the product owner). */
const LANDMARKS = [
  {
    name: 'Marketsquare Uyo',
    aliases: ['marketsquare', 'market square', 'market square uyo'],
    address: 'Marketsquare Uyo, Itiam Etoi Road, Uyo',
    lat: 4.99795,
    lng: 7.940577,
    category: 'supermarket',
    notes: 'Uses the Ibom Tropicana complex coordinates. Not verified on site.',
  },
  {
    name: 'Secretariat Junction',
    aliases: ['secretariat junction uyo'],
    address: 'Secretariat Junction, IBB Avenue, Uyo',
    lat: 5.02309,
    lng: 7.90377,
    category: 'junction',
    notes: 'Uses the State Secretariat coordinates. Not verified on site.',
  },
  {
    name: 'De Choice Mall',
    aliases: ['de choice', 'de-choice mall', 'dechoice mall'],
    address: 'De Choice Mall, Ikot Ekpene Road, Uyo',
    lat: 5.03425,
    lng: 7.92702,
    category: 'shopping_mall',
    notes: 'Uses the Ibom Plaza coordinates. Not verified on site.',
  },
];

export class SeedSharedCoordinateLandmarks1798800000001 implements MigrationInterface {
  name = 'SeedSharedCoordinateLandmarks1798800000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const l of LANDMARKS) {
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
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "landmarks" WHERE "name" = ANY($1)`, [
      LANDMARKS.map((l) => l.name),
    ]);
  }
}
