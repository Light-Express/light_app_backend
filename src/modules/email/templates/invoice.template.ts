import { formatLagosDateTime } from '../../../common/dates';
import { formatNaira } from '../../../common/money';
import type { EmailContent } from '../email.types';
import { BRAND, brandedEmail, escapeHtml, pill } from './layout';

/** What the invoice email shows. Built from the `invoices` row (stage 8). */
export interface InvoiceEmailView {
  invoiceNumber: string;
  issuedAt: Date;
  paidAt: Date;
  billedToName: string;
  billedToEmail: string;
  /** "Delivery", "Food order", "Subscription", … */
  purposeLabel: string;
  /** The Paystack reference. */
  reference: string;
  /** e.g. "LX-10254", for deliveries and food orders. */
  orderCode?: string;
  /** Each line in naira; a discount or credit is a negative amount. */
  lines: { description: string; amount: number }[];
  /** What was paid, in naira. */
  total: number;
  /** e.g. "Card via Paystack" */
  paidWith: string;
  /** Named for questions; the From address is no-reply. */
  supportEmail: string;
}

const signed = (amount: number) =>
  amount < 0 ? `&minus;${formatNaira(-amount)}` : formatNaira(amount);

/** One "Label: value" line of the details list; `valueHtml` is already escaped. */
function detailRow(label: string, valueHtml: string): string {
  return `<tr>
<td style="padding:6px 12px 6px 0;width:96px;vertical-align:top;font-size:13px;color:${BRAND.muted};white-space:nowrap">${escapeHtml(label)}:</td>
<td style="padding:6px 0;vertical-align:top;font-size:14px;color:${BRAND.navy};font-weight:600;word-break:break-all">${valueHtml}</td>
</tr>`;
}

/** The invoice for a successful payment, in the app's colours. */
export function invoiceEmail(view: InvoiceEmailView): EmailContent {
  const lines = view.lines
    .map(
      (line) => `<tr>
<td style="padding:12px 0;border-bottom:1px solid ${BRAND.border};font-size:14px;color:${BRAND.navy}">${escapeHtml(line.description)}</td>
<td style="padding:12px 0;border-bottom:1px solid ${BRAND.border};font-size:14px;color:${line.amount < 0 ? BRAND.limeText : BRAND.navy};text-align:right;white-space:nowrap">${signed(line.amount)}</td>
</tr>`,
    )
    .join('');

  const billedTo = `${escapeHtml(view.billedToName)}<br><span style="font-weight:400;font-size:13px;color:${BRAND.muted}">${escapeHtml(view.billedToEmail)}</span>`;
  const details = [
    detailRow('Billed To', billedTo),
    detailRow('Invoice', escapeHtml(view.invoiceNumber)),
    detailRow('Issued', escapeHtml(formatLagosDateTime(view.issuedAt))),
    detailRow('Type', escapeHtml(view.purposeLabel)),
  ];
  if (view.orderCode) {
    details.push(detailRow('Order', escapeHtml(view.orderCode)));
  }
  details.push(detailRow('Reference', escapeHtml(view.reference)));

  const body = `
<div>${pill('PAID', 'success')}</div>
<h1 style="margin:14px 0 4px;font-size:24px;line-height:30px;font-weight:700;color:${BRAND.navy}">Thanks for your payment</h1>
<p style="margin:0 0 20px;font-size:14px;line-height:21px;color:${BRAND.muted}">Here is your invoice. Keep this email for your records.</p>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.pearl};border-radius:12px">
<tr><td style="padding:18px 20px">
<div style="font-size:12px;font-weight:600;color:${BRAND.muted};text-transform:uppercase;letter-spacing:0.06em">Amount paid</div>
<div style="margin-top:4px;font-size:32px;line-height:38px;font-weight:700;color:${BRAND.navy}">${formatNaira(view.total)}</div>
<div style="margin-top:2px;font-size:13px;color:${BRAND.muted}">${escapeHtml(formatLagosDateTime(view.paidAt))} &middot; ${escapeHtml(view.paidWith)}</div>
</td></tr>
</table>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px">${details.join('')}</table>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px">
<tr>
<td style="padding-bottom:8px;border-bottom:1px solid ${BRAND.border};font-size:12px;font-weight:600;color:${BRAND.muted};text-transform:uppercase;letter-spacing:0.06em">Description</td>
<td style="padding-bottom:8px;border-bottom:1px solid ${BRAND.border};font-size:12px;font-weight:600;color:${BRAND.muted};text-transform:uppercase;letter-spacing:0.06em;text-align:right">Amount</td>
</tr>
${lines}
<tr>
<td style="padding:14px 0 0;border-top:2px solid ${BRAND.lime};font-size:16px;font-weight:700;color:${BRAND.navy}">Total paid</td>
<td style="padding:14px 0 0;border-top:2px solid ${BRAND.lime};font-size:16px;font-weight:700;color:${BRAND.navy};text-align:right;white-space:nowrap">${formatNaira(view.total)}</td>
</tr>
</table>`;

  const text = [
    `Light Express invoice ${view.invoiceNumber}`,
    '',
    `Paid ${formatNaira(view.total)} on ${formatLagosDateTime(view.paidAt)} (${view.paidWith}).`,
    '',
    `Billed To: ${view.billedToName}`,
    view.billedToEmail,
    `Invoice: ${view.invoiceNumber}`,
    `Issued: ${formatLagosDateTime(view.issuedAt)}`,
    `Type: ${view.purposeLabel}`,
  ];
  if (view.orderCode) text.push(`Order: ${view.orderCode}`);
  text.push(`Reference: ${view.reference}`, '');
  for (const line of view.lines) {
    const amount =
      line.amount < 0
        ? `-${formatNaira(-line.amount)}`
        : formatNaira(line.amount);
    text.push(`  ${line.description}: ${amount}`);
  }
  text.push(
    `  Total paid: ${formatNaira(view.total)}`,
    '',
    `Questions? Email our support team at ${view.supportEmail}.`,
  );

  return {
    subject: `Your Light Express invoice ${view.invoiceNumber}`,
    html: brandedEmail({
      preheader: `${formatNaira(view.total)} paid. Invoice ${view.invoiceNumber}.`,
      body,
      supportEmail: view.supportEmail,
    }),
    text: text.join('\n'),
  };
}
