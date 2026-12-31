import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { EncryptionService } from './encryption.service';

const withKey = (key: string) =>
  new EncryptionService({
    get: () => key,
  } as unknown as ConfigService<Env, true>);

describe('EncryptionService', () => {
  const service = withKey('a-test-key-that-is-at-least-32-characters');

  it('reads back what it wrote', () => {
    const stored = service.encrypt('482913');
    expect(stored).toMatch(/^v1\./);
    expect(stored).not.toContain('482913');
    expect(service.decrypt(stored)).toBe('482913');
  });

  it('gives a different result each time', () => {
    expect(service.encrypt('482913')).not.toBe(service.encrypt('482913'));
  });

  it('refuses changed values and other keys', () => {
    const stored = service.encrypt('482913');
    const parts = stored.split('.');
    parts[3] = Buffer.from('000000').toString('base64url');
    expect(() => service.decrypt(parts.join('.'))).toThrow();
    expect(() =>
      withKey('another-key-that-is-at-least-32-characters').decrypt(stored),
    ).toThrow();
    expect(() => service.decrypt('plain')).toThrow();
  });
});
