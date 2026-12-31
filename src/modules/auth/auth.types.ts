import type { AppException } from '../../common/errors/app.exception';
import type { UserRole } from '../../domain';
import type { UserResponse } from '../users/users.types';

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export type AuthSession = Tokens & { user: UserResponse };

/** A session with its refresh token, which looks like `<sessionId>.<secret>`. */
export interface IssuedSession {
  sessionId: string;
  userId: string;
  refreshToken: string;
}

/** Claims inside an access token (JWT). */
export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  sid: string;
}

export type OtpIssueResult =
  | { status: 'sent' }
  | { status: 'cooldown' | 'locked'; retryAfterSeconds: number };

export type OtpVerifyOutcome =
  { ok: true; userId: string } | { ok: false; error: AppException };
