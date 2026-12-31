import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JobRunner } from '../../common/jobs/job-runner.service';
import { OrderLifecycleService } from './order-lifecycle.service';

/** Orders' scheduled jobs. Each runs on one instance at a time. */
@Injectable()
export class OrdersJobs {
  constructor(
    private readonly jobs: JobRunner,
    private readonly lifecycle: OrderLifecycleService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async abandonUnpaid(): Promise<void> {
    await this.jobs.run('orders.abandon-unpaid', () =>
      this.lifecycle.abandonUnpaid(),
    );
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async releaseScheduled(): Promise<void> {
    await this.jobs.run('orders.release-scheduled', () =>
      this.lifecycle.releaseScheduled(),
    );
  }
}
