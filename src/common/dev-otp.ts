import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

/**
 * TEMPORARY, until an email service is connected (DEV_EXPOSE_OTP=true).
 * The verification code is returned in the `X-Dev-Otp` response header so the app can show it,
 * instead of emailing it. Anyone who can call the API can then read the code for any account,
 * so this must be OFF once real users sign up.
 */
export const DEV_OTP_HEADER = 'X-Dev-Otp';

const store = new AsyncLocalStorage<{ code?: string }>();

/** Remember the code just issued for this request (no-op outside a request). */
export function recordDevOtp(code: string): void {
  const state = store.getStore();
  if (state) state.code = code;
}

/** Adds the header to the response (success or error) of the request that issued a code. */
export function devOtpMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  const state: { code?: string } = {};
  const writeHead = res.writeHead.bind(res) as (...args: unknown[]) => Response;
  (res as { writeHead: unknown }).writeHead = (...args: unknown[]) => {
    if (state.code && !res.headersSent)
      res.setHeader(DEV_OTP_HEADER, state.code);
    return writeHead(...args);
  };
  store.run(state, next);
}
