import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePricingSettings1797485521780 implements MigrationInterface {
  name = 'CreatePricingSettings1797485521780';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "pricing_settings" ("id" smallint NOT NULL DEFAULT '1', "max_drops" integer NOT NULL, "cancellation_fee" integer NOT NULL, "standard_first_drop_price" integer NOT NULL, "standard_additional_drop_increment" integer NOT NULL, "standard_eta_promise" character varying(40) NOT NULL, "express_first_drop_price" integer NOT NULL, "express_additional_drop_increment" integer NOT NULL, "express_eta_promise" character varying(40) NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "ck_pricing_settings_prices" CHECK (cancellation_fee >= 0 AND standard_first_drop_price >= 0 AND standard_additional_drop_increment >= 0 AND express_first_drop_price >= 0 AND express_additional_drop_increment >= 0), CONSTRAINT "ck_pricing_settings_max_drops" CHECK (max_drops BETWEEN 1 AND 50), CONSTRAINT "ck_pricing_settings_single_row" CHECK (id = 1), CONSTRAINT "PK_622d1dfc3ddcd144464036020fb" PRIMARY KEY ("id"))`,
    );
    // The rates the app ships with (DEFAULT_PRICING in pricing.service.ts).
    await queryRunner.query(
      `INSERT INTO "pricing_settings" ("id", "max_drops", "cancellation_fee", "standard_first_drop_price", "standard_additional_drop_increment", "standard_eta_promise", "express_first_drop_price", "express_additional_drop_increment", "express_eta_promise") VALUES (1, 10, 300, 1500, 300, 'Within 3 hours', 2500, 350, 'Within 60 minutes')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "pricing_settings"`);
  }
}
