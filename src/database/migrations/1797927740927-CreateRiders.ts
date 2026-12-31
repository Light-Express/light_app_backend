import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRiders1797927740927 implements MigrationInterface {
  name = 'CreateRiders1797927740927';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "riders" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "user_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "phone" character varying(20) NOT NULL, "photo_url" character varying(512), "vehicle" character varying(60) NOT NULL, "plate_number" character varying(20) NOT NULL, "rating" numeric(3,2) NOT NULL DEFAULT '5', "rating_count" integer NOT NULL DEFAULT '0', "status" character varying(8) NOT NULL DEFAULT 'OFFLINE', "last_lat" double precision, "last_lng" double precision, "last_heading" double precision, "last_seen_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "REL_8d3d41e9ec12eff82b325fa8c0" UNIQUE ("user_id"), CONSTRAINT "ck_riders_rating" CHECK (rating >= 1 AND rating <= 5 AND rating_count >= 0), CONSTRAINT "PK_6c17e67f760677500c29d68e689" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_riders_status_seen" ON "riders" ("status", "last_seen_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "order_offers" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "rider_id" uuid NOT NULL, "status" character varying(10) NOT NULL, "round" smallint NOT NULL, "offered_at" TIMESTAMP WITH TIME ZONE NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "responded_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_1bffc1972713d7342168ba014a3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_order_offers_order_round" ON "order_offers" ("order_id", "round") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_order_offers_open_rider" ON "order_offers" ("rider_id") WHERE status = 'OFFERED'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "uq_order_offers_open_order" ON "order_offers" ("order_id") WHERE status = 'OFFERED'`,
    );
    await queryRunner.query(
      `ALTER TABLE "riders" ADD CONSTRAINT "FK_8d3d41e9ec12eff82b325fa8c07" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_offers" ADD CONSTRAINT "FK_cd9c5ed995720b34630f06f19d5" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_offers" ADD CONSTRAINT "FK_357ceb6b660d36ca45d72173bf4" FOREIGN KEY ("rider_id") REFERENCES "riders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_offers" DROP CONSTRAINT "FK_357ceb6b660d36ca45d72173bf4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_offers" DROP CONSTRAINT "FK_cd9c5ed995720b34630f06f19d5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "riders" DROP CONSTRAINT "FK_8d3d41e9ec12eff82b325fa8c07"`,
    );
    await queryRunner.query(`DROP INDEX "public"."uq_order_offers_open_order"`);
    await queryRunner.query(`DROP INDEX "public"."uq_order_offers_open_rider"`);
    await queryRunner.query(
      `DROP INDEX "public"."ix_order_offers_order_round"`,
    );
    await queryRunner.query(`DROP TABLE "order_offers"`);
    await queryRunner.query(`DROP INDEX "public"."ix_riders_status_seen"`);
    await queryRunner.query(`DROP TABLE "riders"`);
  }
}
