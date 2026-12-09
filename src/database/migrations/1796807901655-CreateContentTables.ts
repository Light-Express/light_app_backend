import { MigrationInterface, QueryRunner } from 'typeorm';
import { FAQ_SEED, LEGAL_SEED } from '../seeds/content.seed';

export class CreateContentTables1796807901655 implements MigrationInterface {
  name = 'CreateContentTables1796807901655';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "legal_documents" ("kind" character varying(16) NOT NULL, "body" text NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6f9fab5bc063e432b0dbb0c9cb6" PRIMARY KEY ("kind"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "faqs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "question" text NOT NULL, "answer" text NOT NULL, "sort_order" integer NOT NULL DEFAULT '0', "is_published" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_2ddf4f2c910f8e8fa2663a67bf0" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "ix_faqs_published_order" ON "faqs" ("is_published", "sort_order") `,
    );

    // The tables were just created, so the seed cannot duplicate anything.
    for (const [index, faq] of FAQ_SEED.entries()) {
      await queryRunner.query(
        `INSERT INTO "faqs" ("question", "answer", "sort_order") VALUES ($1, $2, $3)`,
        [faq.question, faq.answer, (index + 1) * 10],
      );
    }
    await queryRunner.query(
      `INSERT INTO "legal_documents" ("kind", "body") VALUES ('TERMS', $1), ('PRIVACY', $2)`,
      [LEGAL_SEED.terms, LEGAL_SEED.privacy],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."ix_faqs_published_order"`);
    await queryRunner.query(`DROP TABLE "faqs"`);
    await queryRunner.query(`DROP TABLE "legal_documents"`);
  }
}
