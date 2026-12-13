import type { OtpPurpose } from '../../domain';
import type { EmailContent } from './email.types';

const escapeHtml = (value: string) =>
  value.replaceAll(/[&<>"']/g, (char) => `&#${char.codePointAt(0)};`);

const message = (subject: string, text: string): EmailContent => ({
  subject,
  text,
  html: `<p>${escapeHtml(text)}</p>`,
});

const otpCopy: Record<OtpPurpose, [string, (code: string) => string]> = {
  VERIFY: [
    'Verify your email',
    (code) => `Your Light Express code is ${code}. It expires in 10 minutes.`,
  ],
  LOGIN: [
    'Your sign-in code',
    (code) =>
      `Use ${code} to sign in to Light Express. It expires in 10 minutes. If this wasn't you, ignore this email.`,
  ],
  RESET: [
    'Reset your password',
    (code) =>
      `Use ${code} to reset your Light Express password. It expires in 10 minutes. If this wasn't you, ignore this email.`,
  ],
  CHANGE_EMAIL: [
    'Confirm your new email',
    (code) =>
      `Use ${code} to confirm this address for your Light Express account. It expires in 10 minutes.`,
  ],
};

export function otpEmail(code: string, purpose: OtpPurpose) {
  const [subject, text] = otpCopy[purpose];
  return message(subject, text(code));
}

export const welcomeEmail = (name: string) =>
  message('Welcome to Light Express', `Welcome to Light Express, ${name}.`);

export const emailChangedEmail = (newEmail: string) =>
  message(
    'Your email was changed',
    `The email on your Light Express account was changed to ${newEmail}. If this wasn't you, contact support.`,
  );
