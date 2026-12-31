import { jest } from '@jest/globals';
import type { ExecutionContext } from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';
import {
  PLACES_LIMIT_PER_MINUTE,
  PlacesRateLimitGuard,
} from './places.rate-limit';

const as = (userId: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ user: { id: userId } }) }),
  }) as unknown as ExecutionContext;

describe('PlacesRateLimitGuard', () => {
  afterEach(() => jest.useRealTimers());

  it('allows 30 requests a minute per user, then answers 429 until the minute ends', () => {
    jest.useFakeTimers();
    const guard = new PlacesRateLimitGuard();
    for (let i = 0; i < PLACES_LIMIT_PER_MINUTE; i += 1) {
      expect(guard.canActivate(as('ada'))).toBe(true);
    }
    expect(() => guard.canActivate(as('ada'))).toThrow(AppException);
    try {
      guard.canActivate(as('ada'));
    } catch (error) {
      expect((error as AppException).getStatus()).toBe(429);
      expect((error as AppException).getResponse()).toMatchObject({
        code: 'RATE_LIMITED',
        details: { retryAfterSeconds: 60 },
      });
    }
    expect(guard.canActivate(as('bola'))).toBe(true);

    jest.advanceTimersByTime(60_000);
    expect(guard.canActivate(as('ada'))).toBe(true);
  });
});
