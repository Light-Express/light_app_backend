import { MigrationInterface, QueryRunner } from 'typeorm';

/** Sets the launch delivery prices and lets the ETA promises be empty (the app then shows none). */
export class SeedPricingRates1797990000000 implements MigrationInterface {
  name = 'SeedPricingRates1797990000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "pricing_settings" ALTER COLUMN "standard_eta_promise" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "pricing_settings" ALTER COLUMN "express_eta_promise" DROP NOT NULL`,
    );
    await queryRunner.query(
      `UPDATE "pricing_settings" SET "max_drops" = 5, "cancellation_fee" = 1000, "standard_first_drop_price" = 2000, "standard_additional_drop_increment" = 300, "standard_eta_promise" = NULL, "express_first_drop_price" = 3500, "express_additional_drop_increment" = 500, "express_eta_promise" = NULL, "updated_at" = now() WHERE "id" = 1`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "pricing_settings" SET "max_drops" = 10, "cancellation_fee" = 300, "standard_first_drop_price" = 1500, "standard_additional_drop_increment" = 300, "standard_eta_promise" = 'Within 3 hours', "express_first_drop_price" = 2500, "express_additional_drop_increment" = 350, "express_eta_promise" = 'Within 60 minutes' WHERE "id" = 1`,
    );
    await queryRunner.query(
      `ALTER TABLE "pricing_settings" ALTER COLUMN "standard_eta_promise" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "pricing_settings" ALTER COLUMN "express_eta_promise" SET NOT NULL`,
    );
  }
}
