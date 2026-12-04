// Used only by the TypeORM CLI (`npm run migration:*`).
import 'dotenv/config';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { validateEnv } from '../config/env';
import { databaseOptions } from './database.options';

const env = validateEnv(process.env);

export default new DataSource({
  // Schema changes go over the direct connection, not Neon's pooler.
  ...databaseOptions(env, env.DATABASE_DIRECT_URL || env.DATABASE_URL),
  entities: [join(__dirname, '../modules/**/*.entity{.ts,.js}')],
  migrations: [join(__dirname, 'migrations/*{.ts,.js}')],
});
