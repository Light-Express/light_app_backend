import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsersTable1796410600451 implements MigrationInterface {
  name = 'CreateUsersTable1796410600451';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "full_name" character varying(120) NOT NULL, "email" character varying(254) NOT NULL, "phone" character varying(20) NOT NULL, "password_hash" character varying NOT NULL, "role" character varying(16) NOT NULL DEFAULT 'CUSTOMER', "email_verified_at" TIMESTAMP WITH TIME ZONE, "avatar_url" character varying, "theme_pref" character varying(8) NOT NULL DEFAULT 'system', "deletion_scheduled_for" TIMESTAMP WITH TIME ZONE, "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "uq_users_email" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
