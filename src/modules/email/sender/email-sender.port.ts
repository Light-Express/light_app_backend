/**
 * What the email module needs from a provider. `ZeptoMailSender` sends through ZeptoMail's HTTPS
 * API (never SMTP); `LogEmailSender` prints messages in development when no key is set.
 */

/** One email, ready to send. */
export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export abstract class EmailSender {
  /** Sends the email, or throws with the provider's reason so the caller can retry. */
  abstract send(email: OutgoingEmail): Promise<void>;
}
