import { MigrationInterface, QueryRunner } from 'typeorm';
import { LANDMARK_SEED } from '../seeds/landmarks.seed';

export class CreateLandmarks1798000000000 implements MigrationInterface {
  name = 'CreateLandmarks1798000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "landmarks" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "name" character varying(120) NOT NULL, "aliases" text array NOT NULL DEFAULT '{}', "address" character varying(200) NOT NULL, "lat" double precision NOT NULL, "lng" double precision NOT NULL, "category" character varying(24) NOT NULL DEFAULT 'place', "is_active" boolean NOT NULL DEFAULT true, "verified_at" TIMESTAMP WITH TIME ZONE, "notes" text, CONSTRAINT "ck_landmarks_lat" CHECK (lat BETWEEN -90 AND 90), CONSTRAINT "ck_landmarks_lng" CHECK (lng BETWEEN -180 AND 180), CONSTRAINT "PK_landmarks_id" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_landmarks_active" ON "landmarks" ("is_active") `,
    );
    for (const landmark of LANDMARK_SEED) {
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
    await queryRunner.query(`DROP INDEX "public"."ix_landmarks_active"`);
    await queryRunner.query(`DROP TABLE "landmarks"`);
  }
}
