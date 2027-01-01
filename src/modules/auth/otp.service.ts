import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { recordDevOtp } from '../../common/dev-otp';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { SecurityService } from '../../common/security/security.service';
import type { Env } from '../../config/env';
import type { OtpPurpose } from '../../domain';
import { EmailService } from '../email/email.service';
import { otpEmail } from '../email/email.templates';
import type { OtpIssueResult, OtpVerifyOutcome } from './auth.types';
import { OtpCode } from './entities/otp-code.entity';

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_RESEND_MS = 60 * 1000;
export const OTP_LOCK_MS = 15 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
const ATTEMPT_MEMORY_MS = 24 * 60 * 60 * 1000;

const secondsUntil = (time: number) => Math.ceil((time - Date.now()) / 1000);

export const otpLocked = (retryAfterSeconds: number) =>
  new AppException(
    HttpStatus.TOO_MANY_REQUESTS,
    ErrorCode.OTP_LOCKED,
    'Too many wrong codes. Try again later.',
    { retryAfterSeconds },
  );

export const otpCooldown = (retryAfterSeconds: number) =>
  new AppException(
    HttpStatus.TOO_MANY_REQUESTS,
    ErrorCode.OTP_COOLDOWN,
    `We just sent a code. Try again in ${retryAfterSeconds} seconds.`,
    { retryAfterSeconds },
  );

const invalid = (message = 'That code is not valid. Request a new one.') =>
  new AppException(HttpStatus.BAD_REQUEST, ErrorCode.OTP_INVALID, message);

/** Emailed 6-digit codes (LE-AUTH-004): 10 minutes, 60 s between sends, 5 tries then a 15 min lock. */
@Injectable()
export class OtpService {
  constructor(
    @InjectRepository(OtpCode) private readonly codes: Repository<OtpCode>,
    private readonly security: SecurityService,
    private readonly email: EmailService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** `userId: null` records the request without emailing anything. */
  async issue(
    email: string,
    purpose: OtpPurpose,
    userId: string | null,
  ): Promise<OtpIssueResult> {
    const code = this.security.numericCode(6);
    const codeHash = await this.security.hash(code);

    const result = await this.locked<OtpIssueResult>(
      email,
      purpose,
      async (row, repo) => {
        const now = Date.now();
        const lockedUntil = row.lockedUntil?.getTime() ?? 0;
        const lastSent = row.lastSentAt?.getTime() ?? 0;
        if (lockedUntil > now) {
          return {
            status: 'locked',
            retryAfterSeconds: secondsUntil(lockedUntil),
          };
        }
        if (lastSent + OTP_RESEND_MS > now) {
          return {
            status: 'cooldown',
            retryAfterSeconds: secondsUntil(lastSent + OTP_RESEND_MS),
          };
        }
        const forget = lockedUntil > 0 || lastSent + ATTEMPT_MEMORY_MS < now;
        await repo.update(row.id, {
          userId,
          codeHash,
          lastSentAt: new Date(now),
          expiresAt: new Date(now + OTP_TTL_MS),
          attempts: forget ? 0 : row.attempts,
          lockedUntil: null,
        });
        return { status: 'sent' };
      },
    );

    if (result.status === 'sent' && userId) {
      await this.email.queue(
        email,
        otpEmail(code, purpose, this.email.supportEmail),
      );
      if (this.config.get('DEV_EXPOSE_OTP', { infer: true }))
        recordDevOtp(code);
    }
    return result;
  }

  /**
   * Consumes a correct code and returns the account it was issued to.
   * Pass `ownerId` when only that signed-in user may use the code.
   */
  async verify(
    email: string,
    purpose: OtpPurpose,
    code: string,
    ownerId?: string,
  ): Promise<string> {
    // Errors are returned, not thrown, so that the attempt counter is committed.
    const outcome = await this.locked<OtpVerifyOutcome>(
      email,
      purpose,
      async (row, repo) => {
        const now = Date.now();
        const lockedUntil = row.lockedUntil?.getTime() ?? 0;
        if (lockedUntil > now) {
          return { ok: false, error: otpLocked(secondsUntil(lockedUntil)) };
        }
        if (!row.codeHash || (ownerId && row.userId !== ownerId)) {
          return { ok: false, error: invalid() };
        }
        if ((row.expiresAt?.getTime() ?? 0) < now) {
          return {
            ok: false,
            error: new AppException(
              HttpStatus.BAD_REQUEST,
              ErrorCode.OTP_EXPIRED,
              'That code has expired. Request a new one.',
            ),
          };
        }
        if (!(await this.security.verify(code, row.codeHash))) {
          const attempts = row.attempts + 1;
          const lock = attempts >= OTP_MAX_ATTEMPTS;
          const changes: Partial<OtpCode> = { attempts };
          if (lock) {
            changes.lockedUntil = new Date(now + OTP_LOCK_MS);
            changes.codeHash = null;
          }
          await repo.update(row.id, changes);
          if (lock) return { ok: false, error: otpLocked(OTP_LOCK_MS / 1000) };
          const left = OTP_MAX_ATTEMPTS - attempts;
          const attemptsLeft = left === 1 ? '1 attempt' : `${left} attempts`;
          return {
            ok: false,
            error: invalid(`Incorrect code. ${attemptsLeft} left.`),
          };
        }
        await repo.delete(row.id);
        return row.userId
          ? { ok: true, userId: row.userId }
          : { ok: false, error: invalid() };
      },
    );

    if (!outcome.ok) throw outcome.error;
    return outcome.userId;
  }

  /** True when this user has an outstanding code of this kind for this address. */
  pending(email: string, purpose: OtpPurpose, userId: string) {
    return this.codes.existsBy({ email, purpose, userId });
  }

  async discard(email: string): Promise<void> {
    await this.codes.delete({ email });
  }

  /** Runs `work` while holding a row lock, so parallel requests cannot dodge the limits. */
  private locked<T>(
    email: string,
    purpose: OtpPurpose,
    work: (row: OtpCode, repo: Repository<OtpCode>) => Promise<T>,
  ): Promise<T> {
    return this.codes.manager.transaction(async (manager) => {
      const repo = manager.getRepository(OtpCode);
      await repo
        .createQueryBuilder()
        .insert()
        .values({ email, purpose })
        .orIgnore()
        .execute();
      const row = await repo.findOneOrFail({
        where: { email, purpose },
        lock: { mode: 'pessimistic_write' },
      });
      return work(row, repo);
    });
  }
}
