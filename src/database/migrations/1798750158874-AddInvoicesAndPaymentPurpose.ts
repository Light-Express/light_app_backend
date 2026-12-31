import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Payment purpose becomes a Postgres enum (`ORDER` is now `DELIVERY`, and `FOOD_ORDER` is new),
 * and every successful payment can have one invoice.
 *
 * Written by hand: TypeORM's generated version drops `payments.kind` and adds it back, which
 * would wipe the purpose of every existing payment. Here the column is converted in place.
 */
export class AddInvoicesAndPaymentPurpose1798750158874 implements MigrationInterface {
  name = 'AddInvoicesAndPaymentPurpose1798750158874';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."payment_purpose" AS ENUM('DELIVERY', 'FOOD_ORDER', 'SUBSCRIPTION', 'TOP_UP', 'RENEWAL')`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ALTER COLUMN "kind" TYPE "public"."payment_purpose" USING (CASE "kind" WHEN 'ORDER' THEN 'DELIVERY' ELSE "kind" END)::"public"."payment_purpose"`,
    );

    await queryRunner.query(
      `CREATE TYPE "public"."invoice_email_status" AS ENUM('QUEUED', 'SENT', 'FAILED')`,
    );
    // Numbers invoices LX-INV-000001, LX-INV-000002, … A sequence never hands out a number twice.
    await queryRunner.query(`CREATE SEQUENCE "invoice_number_seq"`);
    await queryRunner.query(
      `CREATE TABLE "invoices" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "invoice_number" character varying(20) NOT NULL, "user_id" uuid NOT NULL, "payment_id" uuid NOT NULL, "type" "public"."payment_purpose" NOT NULL, "order_id" uuid, "amount" integer NOT NULL, "currency" character varying(3) NOT NULL DEFAULT 'NGN', "billed_to_name" character varying(120) NOT NULL, "billed_to_email" character varying(254) NOT NULL, "line_items" jsonb NOT NULL, "issued_at" TIMESTAMP WITH TIME ZONE NOT NULL, "email_status" "public"."invoice_email_status" NOT NULL DEFAULT 'QUEUED', "emailed_at" TIMESTAMP WITH TIME ZONE, "email_attempts" smallint NOT NULL DEFAULT '0', "last_email_error" character varying(300), CONSTRAINT "uq_invoices_invoice_number" UNIQUE ("invoice_number"), CONSTRAINT "REL_02781c49b25ceb502571f0315f" UNIQUE ("payment_id"), CONSTRAINT "PK_668cef7c22a427fd822cc1be3ce" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_invoices_user_issued" ON "invoices" ("user_id", "issued_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD CONSTRAINT "FK_26daf5e433d6fb88ee32ce93637" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD CONSTRAINT "FK_02781c49b25ceb502571f0315f6" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD CONSTRAINT "FK_ea83c3b911906a3578de2340fdf" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "invoices"`);
    await queryRunner.query(`DROP SEQUENCE "invoice_number_seq"`);
    await queryRunner.query(`DROP TYPE "public"."invoice_email_status"`);
    await queryRunner.query(
      `ALTER TABLE "payments" ALTER COLUMN "kind" TYPE character varying(16) USING (CASE "kind" WHEN 'DELIVERY' THEN 'ORDER' ELSE "kind"::text END)`,
    );
    await queryRunner.query(`DROP TYPE "public"."payment_purpose"`);
  }
}
