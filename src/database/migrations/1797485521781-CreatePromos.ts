import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePromos1797485521781 implements MigrationInterface {
  name = 'CreatePromos1797485521781';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "promos" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "code" character varying(40) NOT NULL, "type" character varying(8) NOT NULL, "value" integer NOT NULL, "min_subtotal" integer, "starts_at" TIMESTAMP WITH TIME ZONE, "expires_at" TIMESTAMP WITH TIME ZONE, "max_redemptions" integer, "per_user_limit" integer NOT NULL DEFAULT '1', "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "uq_promos_code" UNIQUE ("code"), CONSTRAINT "ck_promos_per_user_limit" CHECK (per_user_limit >= 1), CONSTRAINT "ck_promos_value" CHECK (value > 0 AND (type <> 'PERCENT' OR value <= 100)), CONSTRAINT "PK_ac05363b0734f3842a720d20bcc" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "promo_redemptions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "promo_id" uuid NOT NULL, "user_id" uuid NOT NULL, "order_id" uuid NOT NULL, "discount" integer NOT NULL, CONSTRAINT "uq_promo_redemptions_order" UNIQUE ("order_id"), CONSTRAINT "PK_34a930e5657a7e0a837b0bb41c9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_promo_redemptions_promo_user" ON "promo_redemptions" ("promo_id", "user_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "promo_redemptions" ADD CONSTRAINT "FK_4e33dae5b3bbb4b4c7055870219" FOREIGN KEY ("promo_id") REFERENCES "promos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "promo_redemptions" ADD CONSTRAINT "FK_8fd9caec505c3d0e23664b79209" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    // The codes the app's mock knows about.
    await queryRunner.query(
      `INSERT INTO "promos" ("code", "type", "value", "min_subtotal", "expires_at") VALUES ('LIGHT10', 'PERCENT', 10, NULL, NULL), ('WELCOME500', 'FLAT', 500, 2000, NULL), ('OLDCODE', 'PERCENT', 20, NULL, '2025-01-01T00:00:00Z')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "promo_redemptions" DROP CONSTRAINT "FK_8fd9caec505c3d0e23664b79209"`,
    );
    await queryRunner.query(
      `ALTER TABLE "promo_redemptions" DROP CONSTRAINT "FK_4e33dae5b3bbb4b4c7055870219"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."ix_promo_redemptions_promo_user"`,
    );
    await queryRunner.query(`DROP TABLE "promo_redemptions"`);
    await queryRunner.query(`DROP TABLE "promos"`);
  }
}
