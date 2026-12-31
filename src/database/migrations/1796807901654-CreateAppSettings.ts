import { MigrationInterface, QueryRunner } from 'typeorm';

/** Launch values, frozen here on purpose: later changes are made in the table, not by editing this file. */
const SEED: Record<string, unknown> = {
  minAppVersion: '1.0.0',
  storeUrl: 'https://lightexpress.ng/download',
  featureFlags: {
    payOnDelivery: false,
    promoBanner: true,
    subscriptions: true,
  },
  promoBanner: {
    title: 'Get 10% off your next delivery',
    subtitle: 'Use code LIGHT10 at checkout',
    code: 'LIGHT10',
  },
  serviceArea: {
    name: 'Uyo',
    center: { lat: 5.0377, lng: 7.9128 },
    radiusKm: 15,
  },
  operatingHours: { start: '07:00', end: '21:00' },
  support: {
    phone: '+2348000000000',
    whatsapp: '+2348000000000',
    email: 'support@lightexpress.ng',
  },
};

export class CreateAppSettings1796807901654 implements MigrationInterface {
  name = 'CreateAppSettings1796807901654';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "app_settings" ("key" character varying(64) NOT NULL, "value" jsonb NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_975c2db59c65c05fd9c6b63a2ab" PRIMARY KEY ("key"))`,
    );
    for (const [key, value] of Object.entries(SEED)) {
      await queryRunner.query(
        `INSERT INTO "app_settings" ("key", "value") VALUES ($1, $2::jsonb) ON CONFLICT ("key") DO NOTHING`,
        [key, JSON.stringify(value)],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "app_settings"`);
  }
}
