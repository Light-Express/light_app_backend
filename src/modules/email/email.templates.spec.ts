import { LOGO_CID } from './brand/logo';
import { emailChangedEmail, otpEmail, welcomeEmail } from './email.templates';
import { BRAND } from './templates/layout';

describe('auth emails', () => {
  it.each(['VERIFY', 'LOGIN', 'RESET', 'CHANGE_EMAIL'] as const)(
    'brands the %s code email and shows the code',
    (purpose) => {
      const email = otpEmail('123456', purpose);
      expect(email.html).toContain('123456');
      expect(email.html).toContain(BRAND.lime);
      expect(email.html).toContain(BRAND.navy);
      expect(email.html).toContain(`cid:${LOGO_CID}`);
      expect(email.text).toContain('123456');
      expect(email.text).toContain('10 minutes');
    },
  );

  it('warns on sign-in and reset codes only', () => {
    expect(otpEmail('123456', 'LOGIN').html).toContain(
      'If this wasn&#39;t you',
    );
    expect(otpEmail('123456', 'VERIFY').html).not.toContain(
      'If this wasn&#39;t you',
    );
  });

  it('welcomes by name, escaped', () => {
    const email = welcomeEmail('Ada <b>');
    expect(email.subject).toBe('Welcome to Light Express');
    expect(email.html).toContain('Welcome to Light Express, Ada &#60;b&#62;');
    expect(email.html).toContain(`cid:${LOGO_CID}`);
  });

  it('flags an email change as a security notice', () => {
    const email = emailChangedEmail('new@example.com');
    expect(email.html).toContain('SECURITY');
    expect(email.html).toContain(BRAND.warning);
    expect(email.text).toContain('changed to new@example.com');
  });
});
