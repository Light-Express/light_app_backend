import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { Env } from '../../config/env';

/**
 * Runs a scheduled job on one instance at a time. A Postgres advisory lock taken inside a
 * transaction is held until the job ends; another instance that cannot take it skips this run.
 * Transaction-level locks also work through Neon's pooler, where session locks do not.
 */
@Injectable()
export class JobRunner {
  private readonly logger = new Logger(JobRunner.name);
  private readonly enabled: boolean;

  constructor(
    private readonly dataSource: DataSource,
    config: ConfigService<Env, true>,
  ) {
    this.enabled = config.get('JOBS_ENABLED', { infer: true });
  }

  /** `false` when jobs are off or another instance is running this one. */
  async run(name: string, work: () => Promise<unknown>): Promise<boolean> {
    if (!this.enabled) return false;
    const runner = this.dataSource.createQueryRunner();
    try {
      await runner.connect();
      await runner.startTransaction();
      const [row] = (await runner.query(
        'SELECT pg_try_advisory_xact_lock(hashtext($1)) AS locked',
        [name],
      )) as { locked: boolean }[];
      if (!row?.locked) {
        await runner.rollbackTransaction();
        return false;
      }
      try {
        await work();
      } catch (error) {
        this.logger.error(
          `Job ${name} failed: ${(error as Error).message}`,
          (error as Error).stack,
        );
      }
      await runner.commitTransaction();
      return true;
    } catch (error) {
      this.logger.error(
        `Job ${name} could not start: ${(error as Error).message}`,
      );
      if (runner.isTransactionActive) await runner.rollbackTransaction();
      return false;
    } finally {
      await runner.release();
    }
  }
}
