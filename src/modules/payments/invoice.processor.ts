import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import {
  QUEUES,
  WORKER_DRAIN_DELAY_SECONDS,
  WORKER_STALLED_INTERVAL_MS,
} from '../../common/queues/queues';
import { type InvoiceJob, InvoicesService } from './invoices.service';

/** The `invoices` worker: makes each invoice and queues its email. A failure is retried. */
@Processor(QUEUES.invoices, {
  concurrency: 2,
  drainDelay: WORKER_DRAIN_DELAY_SECONDS,
  stalledInterval: WORKER_STALLED_INTERVAL_MS,
})
export class InvoiceProcessor extends WorkerHost {
  constructor(private readonly invoices: InvoicesService) {
    super();
  }

  async process(job: Job<InvoiceJob>): Promise<void> {
    await this.invoices.issueAndSend(job.data.reference);
  }
}
