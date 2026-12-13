import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { AuthenticatedRequest } from '../../common/request-user';

export const PLACES_LIMIT_PER_MINUTE = 30;
const WINDOW_MS = 60 * 1000;
/** Expired windows are cleared once this many users are tracked. */
const PRUNE_AT = 10_000;

interface Window {
  count: number;
  resetAt: number;
}

/**
 * 30 requests per minute per user, to protect the geocoding key. Runs after the global auth
 * guard, so it counts by user rather than by IP. Counted in memory, per server instance.
 */
@Injectable()
export class PlacesRateLimitGuard implements CanActivate {
  private readonly windows = new Map<string, Window>();

  canActivate(context: ExecutionContext): boolean {
    const userId = context.switchToHttp().getRequest<AuthenticatedRequest>()
      .user?.id;
    if (!userId) return true;

    const now = Date.now();
    let window = this.windows.get(userId);
    if (!window || window.resetAt <= now) {
      if (this.windows.size >= PRUNE_AT) this.prune(now);
      window = { count: 0, resetAt: now + WINDOW_MS };
      this.windows.set(userId, window);
    }

    window.count += 1;
    if (window.count > PLACES_LIMIT_PER_MINUTE) {
      throw new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        ErrorCode.RATE_LIMITED,
        'Too many searches. Please wait a moment and try again.',
        { retryAfterSeconds: Math.ceil((window.resetAt - now) / 1000) },
      );
    }
    return true;
  }

  private prune(now: number) {
    for (const [userId, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(userId);
    }
  }
}
