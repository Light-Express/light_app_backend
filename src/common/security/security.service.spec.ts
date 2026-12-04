import { SecurityService } from './security.service';

describe('SecurityService', () => {
  const security = new SecurityService();

  it('hashes and verifies a secret', async () => {
    const hash = await security.hash('Password1');
    expect(hash).not.toBe('Password1');
    await expect(security.verify('Password1', hash)).resolves.toBe(true);
    await expect(security.verify('Password2', hash)).resolves.toBe(false);
  });

  it('makes numeric codes of the requested length', () => {
    expect(security.numericCode(6)).toMatch(/^\d{6}$/);
    expect(security.numericCode(4)).toMatch(/^\d{4}$/);
  });

  it('makes unique tokens with stable digests', () => {
    const token = security.randomToken();
    expect(token).not.toBe(security.randomToken());
    expect(security.digest(token)).toBe(security.digest(token));
  });
});
