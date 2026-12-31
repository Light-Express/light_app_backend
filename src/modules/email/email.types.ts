/** What the templates (`email.templates.ts`, `templates/`) produce. */
export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

/** Options for `EmailService.queue`. */
export interface QueueEmailOptions {
  /**
   * Announced with `email.sent` / `email.gave_up` so the caller can record the outcome, e.g.
   * "invoice:<id>". Untagged emails announce nothing.
   */
  tag?: string;
  /** A fixed job id: queueing the same id again while the first is pending does nothing. */
  jobId?: string;
}
