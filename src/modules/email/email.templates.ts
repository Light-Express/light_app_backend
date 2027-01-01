import type { OtpPurpose } from '../../domain';
import type { EmailContent } from './email.types';
import {
  BRAND,
  brandedEmail,
  escapeHtml,
  pill,
  type PillTone,
} from './templates/layout';

const heading = (text: string) =>
  `<h1 style="margin:0 0 12px;font-size:24px;line-height:30px;font-weight:700;color:${BRAND.navy}">${escapeHtml(text)}</h1>`;

const paragraph = (text: string, muted = false) =>
  `<p style="margin:12px 0 0;font-size:${muted ? 14 : 15}px;line-height:${muted ? 21 : 23}px;color:${muted ? BRAND.muted : BRAND.navy}">${escapeHtml(text)}</p>`;

interface OtpCopy {
  subject: string;
  intro: string;
  /** Shown under the code; empty for none. */
  warning: string;
  text: (code: string) => string;
}

const otpCopy: Record<OtpPurpose, OtpCopy> = {
  VERIFY: {
    subject: 'Verify your email',
    intro: 'Use this code to verify your email for Light Express.',
    warning: '',
    text: (code) =>
      `Your Light Express code is ${code}. It expires in 10 minutes.`,
  },
  LOGIN: {
    subject: 'Your sign-in code',
    intro: 'Use this code to sign in to Light Express.',
    warning: "If this wasn't you, ignore this email.",
    text: (code) =>
      `Use ${code} to sign in to Light Express. It expires in 10 minutes. If this wasn't you, ignore this email.`,
  },
  RESET: {
    subject: 'Reset your password',
    intro: 'Use this code to reset your Light Express password.',
    warning: "If this wasn't you, ignore this email.",
    text: (code) =>
      `Use ${code} to reset your Light Express password. It expires in 10 minutes. If this wasn't you, ignore this email.`,
  },
  CHANGE_EMAIL: {
    subject: 'Confirm your new email',
    intro:
      'Use this code to confirm this address for your Light Express account.',
    warning: '',
    text: (code) =>
      `Use ${code} to confirm this address for your Light Express account. It expires in 10 minutes.`,
  },
};

/** A one-time code: big and spaced out on a pearl panel with a lime edge, easy to read and copy. */
export function otpEmail(
  code: string,
  purpose: OtpPurpose,
  supportEmail: string,
): EmailContent {
  const copy = otpCopy[purpose];
  let body = `${heading(copy.subject)}
${paragraph(copy.intro)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;background:${BRAND.pearl};border-radius:12px;border-bottom:3px solid ${BRAND.lime}">
<tr><td align="center" style="padding:20px">
<div style="font-size:34px;line-height:40px;font-weight:700;letter-spacing:10px;color:${BRAND.navy};font-family:'SF Mono',Menlo,Consolas,monospace">${escapeHtml(code)}</div>
<div style="margin-top:6px;font-size:13px;color:${BRAND.muted}">Expires in 10 minutes</div>
</td></tr>
</table>`;
  if (copy.warning) body += paragraph(copy.warning, true);
  return {
    subject: copy.subject,
    text: copy.text(code),
    html: brandedEmail({ preheader: copy.text(code), body, supportEmail }),
  };
}

/** Heading, an optional status label, and a few lines of copy. */
function simpleEmail(input: {
  subject: string;
  title: string;
  lines: string[];
  label?: { text: string; tone: PillTone };
  text: string;
  supportEmail: string;
}): EmailContent {
  let body = '';
  if (input.label) {
    body += `<div style="margin-bottom:14px">${pill(input.label.text, input.label.tone)}</div>`;
  }
  body += heading(input.title);
  input.lines.forEach((line, index) => {
    body += paragraph(line, index > 0);
  });
  return {
    subject: input.subject,
    text: input.text,
    html: brandedEmail({
      preheader: input.text,
      body,
      supportEmail: input.supportEmail,
    }),
  };
}

export const welcomeEmail = (name: string, supportEmail: string) =>
  simpleEmail({
    subject: 'Welcome to Light Express',
    title: `Welcome to Light Express, ${name}`,
    lines: [
      'Your account is ready. Open the app to book your first delivery.',
      `Questions at any point? Email our support team at ${supportEmail}.`,
    ],
    text: `Welcome to Light Express, ${name}.`,
    supportEmail,
  });

export const emailChangedEmail = (newEmail: string, supportEmail: string) =>
  simpleEmail({
    subject: 'Your email was changed',
    title: 'Your email was changed',
    label: { text: 'SECURITY', tone: 'warning' },
    lines: [
      `The email on your Light Express account was changed to ${newEmail}.`,
      `If this wasn't you, email ${supportEmail} straight away so we can secure your account.`,
    ],
    text: `The email on your Light Express account was changed to ${newEmail}. If this wasn't you, email ${supportEmail} straight away.`,
    supportEmail,
  });
