/** What the templates in `email.templates.ts` produce. */
export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}
