import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePayments1797774092230 implements MigrationInterface {
  name = 'CreatePayments1797774092230';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "webhook_events" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "provider" character varying(16) NOT NULL, "event_id" character varying(160) NOT NULL, "type" character varying(60) NOT NULL, "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "processed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "uq_webhook_events_provider_event" UNIQUE ("provider", "event_id"), CONSTRAINT "PK_4cba37e6a0acb5e1fc49c34ebfd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "saved_cards" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "user_id" uuid NOT NULL, "authorization_code_enc" character varying(300) NOT NULL, "last4" character varying(4) NOT NULL, "brand" character varying(30) NOT NULL, "exp_month" character varying(2) NOT NULL, "exp_year" character varying(4) NOT NULL, "signature" character varying(100) NOT NULL, CONSTRAINT "uq_saved_cards_user_signature" UNIQUE ("user_id", "signature"), CONSTRAINT "PK_00718d0da00daa3aec1e7881cbc" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "payments" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "reference" character varying(64) NOT NULL, "user_id" uuid NOT NULL, "kind" character varying(16) NOT NULL, "order_id" uuid, "plan_id" uuid, "amount" integer NOT NULL, "status" character varying(16) NOT NULL, "method" character varying(16) NOT NULL, "save_card" boolean NOT NULL DEFAULT false, "card_id" uuid, "charge_started_at" TIMESTAMP WITH TIME ZONE, "channel" character varying(30), "paystack_id" character varying(40), "paid_at" TIMESTAMP WITH TIME ZONE, "refunded_amount" integer NOT NULL DEFAULT '0', "failure_reason" character varying(200), "raw" jsonb, CONSTRAINT "uq_payments_reference" UNIQUE ("reference"), CONSTRAINT "ck_payments_amounts" CHECK (amount > 0 AND refunded_amount >= 0 AND refunded_amount <= amount), CONSTRAINT "PK_197ab7af18c93fbb0c9b28b4a59" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_payments_status_created" ON "payments" ("status", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_payments_order" ON "payments" ("order_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_payments_user_created" ON "payments" ("user_id", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "saved_cards" ADD CONSTRAINT "FK_4e8d86418013333352e2fed1729" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ADD CONSTRAINT "FK_427785468fb7d2733f59e7d7d39" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ADD CONSTRAINT "FK_b2f7b823a21562eeca20e72b006" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ADD CONSTRAINT "FK_c9801a6931c3543abcfe7a87698" FOREIGN KEY ("card_id") REFERENCES "saved_cards"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payments" DROP CONSTRAINT "FK_c9801a6931c3543abcfe7a87698"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" DROP CONSTRAINT "FK_b2f7b823a21562eeca20e72b006"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" DROP CONSTRAINT "FK_427785468fb7d2733f59e7d7d39"`,
    );
    await queryRunner.query(
      `ALTER TABLE "saved_cards" DROP CONSTRAINT "FK_4e8d86418013333352e2fed1729"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ix_payments_user_created"`);
    await queryRunner.query(`DROP INDEX "public"."ix_payments_order"`);
    await queryRunner.query(`DROP INDEX "public"."ix_payments_status_created"`);
    await queryRunner.query(`DROP TABLE "payments"`);
    await queryRunner.query(`DROP TABLE "saved_cards"`);
    await queryRunner.query(`DROP TABLE "webhook_events"`);
  }
}
