/** What the templates (`email.templates.ts`, `templates/`) produce. */
export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}
