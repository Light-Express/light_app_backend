import { EmailSender, type OutgoingEmail } from './email-sender.port';

const TIMEOUT_MS = 10_000;
const KEY_PREFIX = 'Zoho-enczapikey ';

export interface ZeptoMailSettings {
  /** The Send Mail token, with or without its "Zoho-enczapikey " prefix. */
  apiKey: string;
  /** e.g. https://cpaas.zoho.com/v1.1/email */
  apiUrl: string;
  fromAddress: string;
  fromName: string;
  /** Where replies go (support). Optional. */
  replyTo: string;
}

interface ZeptoError {
  error?: {
    code?: string;
    message?: string;
    details?: { message?: string; target?: string }[];
  };
}

/**
 * ZeptoMail over its HTTPS API (port 443). SMTP is never used: many networks and hosts block the
 * SMTP ports, and 443 is always open. The API key never appears in errors or logs.
 */
export class ZeptoMailSender extends EmailSender {
  private readonly authorization: string;

  constructor(private readonly settings: ZeptoMailSettings) {
    super();
    const key = settings.apiKey.trim();
    this.authorization = key.startsWith(KEY_PREFIX) ? key : KEY_PREFIX + key;
  }

  async send(email: OutgoingEmail): Promise<void> {
    const body: Record<string, unknown> = {
      from: {
        address: this.settings.fromAddress,
        name: this.settings.fromName,
      },
      to: [{ email_address: { address: email.to } }],
      subject: email.subject,
      htmlbody: email.html,
      textbody: email.text,
    };
    if (email.inlineImages?.length) {
      body.inline_images = email.inlineImages.map((image) => ({
        cid: image.cid,
        mime_type: image.mimeType,
        content: image.base64,
      }));
    }
    if (this.settings.replyTo) {
      body.reply_to = [
        { address: this.settings.replyTo, name: this.settings.fromName },
      ];
    }

    const response = await fetch(this.settings.apiUrl, {
      method: 'POST',
      headers: {
        Authorization: this.authorization,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return;
    throw new Error(
      `ZeptoMail refused "${email.subject}": HTTP ${response.status} ${await reasonOf(response)}`.trim(),
    );
  }
}

/** ZeptoMail's own explanation (bad key, unverified sender, …), or nothing if unreadable. */
async function reasonOf(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as ZeptoError;
    const detail = payload.error?.details?.[0]?.message;
    return detail ?? payload.error?.message ?? '';
  } catch {
    return '';
  }
}
