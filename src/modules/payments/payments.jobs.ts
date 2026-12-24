import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JobRunner } from '../../common/jobs/job-runner.service';
import { PaymentsService } from './payments.service';

/** Payments' scheduled jobs. Each runs on one instance at a time. */
@Injectable()
export class PaymentsJobs {
  constructor(
    private readonly jobs: JobRunner,
    private readonly payments: PaymentsService,
  ) {}

  /** Checkouts the app never verified and no webhook settled. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async reconcile(): Promise<void> {
    await this.jobs.run('payments.reconcile', () => this.payments.reconcile());
  }
}
