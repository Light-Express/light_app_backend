/**
 * What the email module needs from a provider. `ZeptoMailSender` sends through ZeptoMail's HTTPS
 * API (never SMTP); `LogEmailSender` prints messages in development when no key is set.
 */

/** An image the HTML shows with `<img src="cid:…">`, sent along with the email. */
export interface InlineImage {
  cid: string;
  mimeType: string;
  base64: string;
}

/** One email, ready to send. */
export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
  inlineImages?: InlineImage[];
}

export abstract class EmailSender {
  /** Sends the email, or throws with the provider's reason so the caller can retry. */
  abstract send(email: OutgoingEmail): Promise<void>;
}

/** What an `emails` job holds: the email, plus the caller's tag if it wants to hear back. */
export interface EmailJob extends OutgoingEmail {
  tag?: string;
}
