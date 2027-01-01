import { formatLagosDateTime } from '../../../common/dates';
import { formatNaira } from '../../../common/money';
import type { EmailContent } from '../email.types';
import { BRAND, brandedEmail, escapeHtml, pill, type PillTone } from './layout';

/** The payment outcomes that get an email instead of an invoice. */
export type PaymentIssue = 'FAILED' | 'REVERSED';

export interface PaymentStatusEmailView {
  status: PaymentIssue;
  firstName: string;
  /** Naira. */
  amount: number;
  /** The Paystack reference, for the customer to quote to support. */
  reference: string;
  /** "Delivery", "Food order", "Subscription", … */
  purposeLabel: string;
  orderCode?: string;
  at: Date;
  /** Named for questions; the From address is no-reply. */
  supportEmail: string;
}

interface Copy {
  pill: string;
  tone: PillTone;
  subject: string;
  heading: string;
  explain: (what: string) => string;
  next: (supportEmail: string) => string;
}

const COPY: Record<PaymentIssue, Copy> = {
  FAILED: {
    pill: 'PAYMENT FAILED',
    tone: 'danger',
    subject: "Your payment didn't go through",
    heading: "Your payment didn't go through",
    explain: (what) => `We couldn't take your payment of ${what}.`,
    next: (supportEmail) =>
      `You can try again from the app. If your bank shows a charge, it is usually returned automatically within a few days. If it isn’t, email ${supportEmail} with the reference below and we’ll sort it out.`,
  },
  REVERSED: {
    pill: 'PAYMENT REVERSED',
    tone: 'warning',
    subject: 'Your payment was reversed',
    heading: 'Your payment was reversed',
    explain: (what) => `Your payment of ${what} was reversed.`,
    next: (supportEmail) =>
      `The money is going back to your card. Banks usually take 5 to 10 working days to show it. If you didn’t expect this, email ${supportEmail} with the reference below.`,
  },
};

/** Tells the customer a payment failed or was reversed, with the reference to quote. */
export function paymentStatusEmail(view: PaymentStatusEmailView): EmailContent {
  const copy = COPY[view.status];
  const next = copy.next(view.supportEmail);
  let what = `${formatNaira(view.amount)} for ${view.purposeLabel.toLowerCase()}`;
  if (view.orderCode) what += ` (order ${view.orderCode})`;

  const body = `
<div>${pill(copy.pill, copy.tone)}</div>
<h1 style="margin:14px 0 4px;font-size:24px;line-height:30px;font-weight:700;color:${BRAND.navy}">${escapeHtml(copy.heading)}</h1>
<p style="margin:12px 0 0;font-size:15px;line-height:23px;color:${BRAND.navy}">Hi ${escapeHtml(view.firstName)}, ${escapeHtml(copy.explain(what))}</p>
<p style="margin:12px 0 0;font-size:14px;line-height:21px;color:${BRAND.muted}">${escapeHtml(next)}</p>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;background:${BRAND.pearl};border-radius:12px">
<tr><td style="padding:16px 20px">
<div style="font-size:12px;font-weight:600;color:${BRAND.muted};text-transform:uppercase;letter-spacing:0.06em">Transaction reference</div>
<div style="margin-top:4px;font-size:16px;font-weight:700;color:${BRAND.navy};font-family:'SF Mono',Menlo,Consolas,monospace;word-break:break-all">${escapeHtml(view.reference)}</div>
<div style="margin-top:4px;font-size:13px;color:${BRAND.muted}">${escapeHtml(formatLagosDateTime(view.at))}</div>
</td></tr>
</table>`;

  const text = [
    `Hi ${view.firstName}, ${copy.explain(what)}`,
    '',
    next,
    '',
    `Transaction reference: ${view.reference}`,
    formatLagosDateTime(view.at),
  ].join('\n');

  return {
    subject: copy.subject,
    html: brandedEmail({
      preheader: `${copy.explain(what)} Reference ${view.reference}.`,
      body,
      supportEmail: view.supportEmail,
    }),
    text,
  };
}
