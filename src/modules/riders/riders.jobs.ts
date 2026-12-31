import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JobRunner } from '../../common/jobs/job-runner.service';
import { DispatchService } from './dispatch/dispatch.service';

/** Riders' scheduled jobs. Each runs on one instance at a time. */
@Injectable()
export class RidersJobs {
  constructor(
    private readonly jobs: JobRunner,
    private readonly dispatch: DispatchService,
  ) {}

  /** Expired offers, the 10-minute UNASSIGNED rule and the next offers. */
  @Cron(CronExpression.EVERY_30_SECONDS)
  async dispatchRound(): Promise<void> {
    await this.jobs.run('riders.dispatch', () => this.dispatch.runRound());
  }
}
