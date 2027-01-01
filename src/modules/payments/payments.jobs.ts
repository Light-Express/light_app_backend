import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { JobRunner } from '../../common/jobs/job-runner.service';
import type { Env } from '../../config/env';
import { InvoicesService } from './invoices.service';
import { PaymentsService } from './payments.service';

/** Payments' scheduled jobs. Each runs on one instance at a time. */
@Injectable()
export class PaymentsJobs {
  constructor(
    private readonly jobs: JobRunner,
    private readonly payments: PaymentsService,
    private readonly invoices: InvoicesService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Checkouts the app never verified and no webhook settled. */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async reconcile(): Promise<void> {
    await this.jobs.run('payments.reconcile', () => this.payments.reconcile());
  }

  /** Successful payments whose invoice was lost (see `InvoicesService.queueMissing`). */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async invoiceSafetyNet(): Promise<void> {
    const since = this.config.get('INVOICES_SINCE', { infer: true });
    if (!since) return;
    await this.jobs.run('payments.invoice-safety-net', () =>
      this.invoices.queueMissing(since),
    );
  }
}
