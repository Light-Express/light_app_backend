import { DataSource } from 'typeorm';

/**
 * Points the app at TEST_DATABASE_URL and applies every migration (already-applied ones are skipped).
 * Add each new migration here: the e2e suites cannot glob them under Jest's ESM loader.
 */
export async function migrateTestDatabase(testUrl: string): Promise<void> {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: testUrl,
    DATABASE_DIRECT_URL: '',
    SMTP_HOST: '',
    MAPTILER_API_KEY: '',
    PAYSTACK_SECRET_KEY: '',
    PAYSTACK_PUBLIC_KEY: '',
    JOBS_ENABLED: 'false',
    // The saved-card code stays tested while it is switched off for real users.
    SAVE_CARDS_ENABLED: 'true',
  });
  const { databaseOptions } =
    await import('../../src/database/database.options.js');
  const { validateEnv } = await import('../../src/config/env.js');
  const migrations = await Promise.all([
    import('../../src/database/migrations/1796410600451-CreateUsersTable.js'),
    import('../../src/database/migrations/1796413429877-CreateAuthTables.js'),
    import('../../src/database/migrations/1796807901654-CreateAppSettings.js'),
    import('../../src/database/migrations/1796807901655-CreateContentTables.js'),
    import('../../src/database/migrations/1797159818219-CreateAddresses.js'),
    import('../../src/database/migrations/1797485521780-CreatePricingSettings.js'),
    import('../../src/database/migrations/1797485521781-CreatePromos.js'),
    import('../../src/database/migrations/1797763412913-CreateOrders.js'),
    import('../../src/database/migrations/1797774092230-CreatePayments.js'),
    import('../../src/database/migrations/1797927740926-AddDeliveryProgress.js'),
    import('../../src/database/migrations/1797927740927-CreateRiders.js'),
    import('../../src/database/migrations/1798750158874-AddInvoicesAndPaymentPurpose.js'),
  ]);

  const migrator = new DataSource({
    ...databaseOptions(validateEnv(process.env)),
    migrations: migrations.flatMap((exports) => Object.values(exports)),
  });
  await migrator.initialize();
  try {
    await migrator.runMigrations({ transaction: 'all' });
  } finally {
    await migrator.destroy();
  }
}
