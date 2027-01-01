import { LOGO_CID } from './brand/logo';
import { emailChangedEmail, otpEmail, welcomeEmail } from './email.templates';
import { BRAND } from './templates/layout';

const SUPPORT = 'help@example.com';

describe('auth emails', () => {
  it.each(['VERIFY', 'LOGIN', 'RESET', 'CHANGE_EMAIL'] as const)(
    'brands the %s code email and shows the code',
    (purpose) => {
      const email = otpEmail('123456', purpose, SUPPORT);
      expect(email.html).toContain('123456');
      expect(email.html).toContain(BRAND.lime);
      expect(email.html).toContain(BRAND.navy);
      expect(email.html).toContain(`cid:${LOGO_CID}`);
      expect(email.text).toContain('123456');
      expect(email.text).toContain('10 minutes');
    },
  );

  it('warns on sign-in and reset codes only', () => {
    expect(otpEmail('123456', 'LOGIN', SUPPORT).html).toContain(
      'If this wasn&#39;t you',
    );
    expect(otpEmail('123456', 'VERIFY', SUPPORT).html).not.toContain(
      'If this wasn&#39;t you',
    );
  });

  it('welcomes by name, escaped', () => {
    const email = welcomeEmail('Ada <b>', SUPPORT);
    expect(email.subject).toBe('Welcome to Light Express');
    expect(email.html).toContain('Welcome to Light Express, Ada &#60;b&#62;');
    expect(email.html).toContain(`cid:${LOGO_CID}`);
  });

  it('flags an email change as a security notice', () => {
    const email = emailChangedEmail('new@example.com', SUPPORT);
    expect(email.html).toContain('SECURITY');
    expect(email.html).toContain(BRAND.warning);
    expect(email.text).toContain('changed to new@example.com');
    expect(email.text).toContain(`email ${SUPPORT} straight away`);
  });

  it('points to the support address instead of asking for a reply', () => {
    const emails = [
      otpEmail('123456', 'LOGIN', SUPPORT),
      welcomeEmail('Ada', SUPPORT),
      emailChangedEmail('new@example.com', SUPPORT),
    ];
    for (const email of emails) {
      expect(email.html).toContain(`mailto:${SUPPORT}`);
      expect(`${email.html} ${email.text}`).not.toMatch(/reply/i);
    }
  });
});
