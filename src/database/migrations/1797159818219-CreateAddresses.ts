import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAddresses1797159818219 implements MigrationInterface {
  name = 'CreateAddresses1797159818219';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "addresses" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "user_id" uuid NOT NULL, "label" character varying(8) NOT NULL, "custom_label" character varying(40), "notes" character varying(200), "address" character varying(300) NOT NULL, "lat" double precision NOT NULL, "lng" double precision NOT NULL, "place_id" character varying(512), CONSTRAINT "PK_745d8f43d3af10ab8247465e450" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_addresses_user_created" ON "addresses" ("user_id", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "addresses" ADD CONSTRAINT "FK_16aac8a9f6f9c1dd6bcb75ec023" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "addresses" DROP CONSTRAINT "FK_16aac8a9f6f9c1dd6bcb75ec023"`,
    );
    await queryRunner.query(`DROP INDEX "public"."ix_addresses_user_created"`);
    await queryRunner.query(`DROP TABLE "addresses"`);
  }
}
