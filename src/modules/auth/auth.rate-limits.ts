import type { Request } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { ErrorCode } from '../../common/errors/error-codes';

const windowMs = 15 * 60 * 1000;
const message = {
  code: ErrorCode.RATE_LIMITED,
  message: 'Too many attempts. Please try again in a few minutes.',
};

/** Password guessing: failed logins per IP and email. Counted in memory, per server instance. */
export const loginLimiter = () =>
  rateLimit({
    windowMs,
    limit: 10,
    skipSuccessfulRequests: true,
    keyGenerator: (req: Request) => {
      const email = (req.body as { email?: unknown } | undefined)?.email;
      return `${ipKeyGenerator(req.ip ?? '')}:${String(email).trim().toLowerCase()}`;
    },
    message,
  });

/** Stops one client from making the server send large amounts of email. */
export const emailSendLimiter = () =>
  rateLimit({ windowMs, limit: 30, message });
