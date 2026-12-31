import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { type FindOptionsWhere, IsNull, Not, Repository } from 'typeorm';
import { SecurityService } from '../../common/security/security.service';
import type { Env } from '../../config/env';
import type { IssuedSession } from './auth.types';
import { Session } from './entities/session.entity';

/** How long a just-replaced refresh token still works (the app may not have received the new one). */
export const ROTATION_GRACE_MS = 30 * 1000;

/** Refresh tokens look like `<sessionId>.<secret>` and change on every use. */
@Injectable()
export class SessionService {
  constructor(
    @InjectRepository(Session) private readonly sessions: Repository<Session>,
    private readonly security: SecurityService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async create(userId: string, deviceInfo?: string): Promise<IssuedSession> {
    const secret = this.security.randomToken();
    const session = await this.sessions.save(
      this.sessions.create({
        userId,
        refreshTokenHash: this.security.digest(secret),
        expiresAt: this.expiry(),
        deviceInfo: deviceInfo?.slice(0, 255) ?? null,
      }),
    );
    return {
      sessionId: session.id,
      userId,
      refreshToken: `${session.id}.${secret}`,
    };
  }

  /** Exchanges a refresh token for a new one. Returns null when it must not be honoured. */
  async rotate(refreshToken: string): Promise<IssuedSession | null> {
    const [id, secret] = refreshToken.split('.');
    if (!id || !secret || !isUUID(id)) return null;
    const presented = this.security.digest(secret);

    return this.sessions.manager.transaction(async (manager) => {
      const repo = manager.getRepository(Session);
      const session = await repo.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      const now = Date.now();
      if (!session || session.revokedAt || session.expiresAt.getTime() < now) {
        return null;
      }
      const current = presented === session.refreshTokenHash;
      const justReplaced =
        presented === session.previousTokenHash &&
        now - (session.rotatedAt?.getTime() ?? 0) < ROTATION_GRACE_MS;
      if (!current && !justReplaced) {
        // An old token came back: it may have been stolen, so end the session.
        await repo.update(id, { revokedAt: new Date(now) });
        return null;
      }
      const next = this.security.randomToken();
      const changes: Partial<Session> = {
        refreshTokenHash: this.security.digest(next),
        expiresAt: this.expiry(),
      };
      // A retry with the just-replaced token must not move the grace window.
      if (current) {
        changes.previousTokenHash = presented;
        changes.rotatedAt = new Date(now);
      }
      await repo.update(id, changes);
      return {
        sessionId: id,
        userId: session.userId,
        refreshToken: `${id}.${next}`,
      };
    });
  }

  /** New refresh token for a live session, e.g. after the account's email changes. */
  async reissue(
    sessionId: string,
    userId: string,
  ): Promise<IssuedSession | null> {
    const secret = this.security.randomToken();
    const result = await this.sessions.update(
      { id: sessionId, userId, revokedAt: IsNull() },
      {
        refreshTokenHash: this.security.digest(secret),
        previousTokenHash: null,
        expiresAt: this.expiry(),
      },
    );
    return result.affected
      ? { sessionId, userId, refreshToken: `${sessionId}.${secret}` }
      : null;
  }

  async revoke(sessionId: string, userId: string): Promise<void> {
    await this.sessions.update(
      { id: sessionId, userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  async revokeAll(userId: string, exceptSessionId?: string): Promise<void> {
    const where: FindOptionsWhere<Session> = { userId, revokedAt: IsNull() };
    if (exceptSessionId) where.id = Not(exceptSessionId);
    await this.sessions.update(where, { revokedAt: new Date() });
  }

  private expiry(): Date {
    const days = this.config.get('REFRESH_TTL_DAYS', { infer: true });
    return new Date(Date.now() + days * 86_400_000);
  }
}
