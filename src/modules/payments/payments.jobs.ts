import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JobRunner } from '../../common/jobs/job-runner.service';
import { InvoicesService } from './invoices.service';
import { PaymentsService } from './payments.service';

/** Payments' scheduled jobs. Each runs on one instance at a time. */
@Injectable()
export class PaymentsJobs {
  constructor(
    private readonly jobs: JobRunner,
    private readonly payments: PaymentsService,
    private readonly invoices: InvoicesService,
  ) {}

  /** Checkouts the app never verified and no webhook settled. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async reconcile(): Promise<void> {
    await this.jobs.run('payments.reconcile', () => this.payments.reconcile());
  }

  /** Invoices the normal path missed (lost job, restart). Every paid payment gets one. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async invoiceMissing(): Promise<void> {
    await this.jobs.run('payments.invoice-missing', () =>
      this.invoices.issueMissing(),
    );
  }
}
