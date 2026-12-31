import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOrders1797763412913 implements MigrationInterface {
  name = 'CreateOrders1797763412913';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Order codes: LX-10000, LX-10001, … (OrdersService.nextCode).
    await queryRunner.query(
      `CREATE SEQUENCE "order_code_seq" START WITH 10000`,
    );
    await queryRunner.query(
      `CREATE TABLE "quotes" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "delivery_type" character varying(8) NOT NULL, "stops" jsonb NOT NULL, "subtotal" integer NOT NULL, "discount" integer NOT NULL, "total" integer NOT NULL, "promo_code" character varying(40), "eta_minutes" integer, "plan_applied" jsonb, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "used_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_99a0e8bcbcd8719d3a41f23c263" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_quotes_expires_at" ON "quotes" ("expires_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "order_stops" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "order_id" uuid NOT NULL, "type" character varying(8) NOT NULL, "sequence" smallint NOT NULL, "address" character varying(300) NOT NULL, "lat" double precision NOT NULL, "lng" double precision NOT NULL, "distance_from_pickup_km" double precision NOT NULL, "price" integer NOT NULL, "contact_name" character varying(80) NOT NULL, "contact_phone" character varying(20) NOT NULL, "notes" character varying(200), "status" character varying(12) NOT NULL, "delivery_otp_enc" character varying(200), "pod_photo_url" character varying(512), "received_by" character varying(80), "completed_at" TIMESTAMP WITH TIME ZONE, "fail_reason" character varying(300), CONSTRAINT "uq_order_stops_sequence" UNIQUE ("order_id", "sequence"), CONSTRAINT "PK_b5a540c6fda83d3b9d0a4084e3e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "order_events" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "stop_id" uuid, "status" character varying(24) NOT NULL, "label" character varying(120) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_cc1b82b0fcf1be577d9d7ecbf8b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_order_events_order_created" ON "order_events" ("order_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "order_ratings" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "rider_id" uuid NOT NULL, "stars" smallint NOT NULL, "tags" text array NOT NULL DEFAULT '{}', "comment" character varying(500), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "REL_ac2ea4d30e34d7bb72afd11cea" UNIQUE ("order_id"), CONSTRAINT "ck_order_ratings_stars" CHECK (stars BETWEEN 1 AND 5), CONSTRAINT "PK_6d707a3d524f0038d682da8d9ee" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "orders" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "code" character varying(16) NOT NULL, "user_id" uuid NOT NULL, "status" character varying(24) NOT NULL, "delivery_type" character varying(8) NOT NULL, "scheduled_for" TIMESTAMP WITH TIME ZONE, "package" jsonb NOT NULL, "package_photo_url" character varying(512), "subtotal" integer NOT NULL, "discount" integer NOT NULL, "total" integer NOT NULL, "payment_status" character varying(16) NOT NULL, "payment_method" character varying(60), "credit_used" integer NOT NULL DEFAULT '0', "credit_returned" integer, "refund_amount" integer, "rider_id" uuid, "eta_minutes" integer, "cancel_reason" character varying(300), "tracking_token" character varying(64) NOT NULL, "closed_at" TIMESTAMP WITH TIME ZONE, "app_feedback" character varying(1000), "promo_id" uuid, CONSTRAINT "uq_orders_tracking_token" UNIQUE ("tracking_token"), CONSTRAINT "uq_orders_code" UNIQUE ("code"), CONSTRAINT "ck_orders_money" CHECK (subtotal >= 0 AND discount >= 0 AND total >= 0 AND credit_used >= 0), CONSTRAINT "PK_710e2d4957aa5878dfe94e4ac2f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_orders_status" ON "orders" ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_orders_user_created" ON "orders" ("user_id", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "quotes" ADD CONSTRAINT "FK_adc561cc8195c80ec2eee9cee47" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_stops" ADD CONSTRAINT "FK_4d32c98ac915751c6aaa12cd1ce" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_events" ADD CONSTRAINT "FK_b33cbf9a59cbee112d94bcb59de" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_events" ADD CONSTRAINT "FK_a5aa213e37c1a12846eb939b48a" FOREIGN KEY ("stop_id") REFERENCES "order_stops"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_ratings" ADD CONSTRAINT "FK_ac2ea4d30e34d7bb72afd11cea2" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_a922b820eeef29ac1c6800e826a" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_4f767f57cf809cc11fbee78f5af" FOREIGN KEY ("promo_id") REFERENCES "promos"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_4f767f57cf809cc11fbee78f5af"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_a922b820eeef29ac1c6800e826a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_ratings" DROP CONSTRAINT "FK_ac2ea4d30e34d7bb72afd11cea2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_events" DROP CONSTRAINT "FK_a5aa213e37c1a12846eb939b48a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_events" DROP CONSTRAINT "FK_b33cbf9a59cbee112d94bcb59de"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_stops" DROP CONSTRAINT "FK_4d32c98ac915751c6aaa12cd1ce"`,
    );
    await queryRunner.query(
      `ALTER TABLE "quotes" DROP CONSTRAINT "FK_adc561cc8195c80ec2eee9cee47"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ix_orders_user_created"`);
    await queryRunner.query(`DROP INDEX "public"."ix_orders_status"`);
    await queryRunner.query(`DROP TABLE "orders"`);
    await queryRunner.query(`DROP TABLE "order_ratings"`);
    await queryRunner.query(
      `DROP INDEX "public"."ix_order_events_order_created"`,
    );
    await queryRunner.query(`DROP TABLE "order_events"`);
    await queryRunner.query(`DROP TABLE "order_stops"`);
    await queryRunner.query(`DROP INDEX "public"."ix_quotes_expires_at"`);
    await queryRunner.query(`DROP TABLE "quotes"`);
    await queryRunner.query(`DROP SEQUENCE "order_code_seq"`);
  }
}
