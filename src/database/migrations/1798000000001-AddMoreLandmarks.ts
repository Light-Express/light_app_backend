import { MigrationInterface, QueryRunner } from 'typeorm';
import { MORE_LANDMARK_SEED } from '../seeds/landmarks.seed';

/** More Uyo landmarks (approximate coordinates, unverified: see the seed file). */
export class AddMoreLandmarks1798000000001 implements MigrationInterface {
  name = 'AddMoreLandmarks1798000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const landmark of MORE_LANDMARK_SEED) {
      await queryRunner.query(
        `INSERT INTO "landmarks" ("name", "aliases", "address", "lat", "lng", "category", "notes") VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          landmark.name,
          landmark.aliases,
          landmark.address,
          landmark.lat,
          landmark.lng,
          landmark.category,
          landmark.notes,
        ],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "landmarks" WHERE "name" = ANY($1)`, [
      MORE_LANDMARK_SEED.map((landmark) => landmark.name),
    ]);
  }
}
