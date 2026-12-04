import { Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomInt } from 'node:crypto';

@Injectable()
export class SecurityService {
  /** For passwords, OTP codes and delivery PINs (low-entropy secrets). */
  hash(value: string): Promise<string> {
    return bcrypt.hash(value, 10);
  }

  verify(value: string, hash: string): Promise<boolean> {
    return bcrypt.compare(value, hash);
  }

  /** Uniformly random numeric code, zero-padded to `length` digits. */
  numericCode(length: number): string {
    return randomInt(0, 10 ** length)
      .toString()
      .padStart(length, '0');
  }

  /** Opaque high-entropy token (refresh tokens, public tracking links). */
  randomToken(): string {
    return randomBytes(32).toString('base64url');
  }

  /** Deterministic digest for high-entropy tokens, so they can be looked up. */
  digest(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
