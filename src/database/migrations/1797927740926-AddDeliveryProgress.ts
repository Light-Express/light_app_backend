import { MigrationInterface, QueryRunner } from 'typeorm';

/** Orders: wrong delivery codes per drop, and when the current rider search started. */
export class AddDeliveryProgress1797927740926 implements MigrationInterface {
  name = 'AddDeliveryProgress1797927740926';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_stops" ADD "otp_attempts" smallint NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD "searching_since" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN "searching_since"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_stops" DROP COLUMN "otp_attempts"`,
    );
  }
}
