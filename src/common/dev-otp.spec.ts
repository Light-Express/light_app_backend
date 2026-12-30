import { jest } from '@jest/globals';
import type { Request, Response } from 'express';
import { DEV_OTP_HEADER, devOtpMiddleware, recordDevOtp } from './dev-otp';

function fakeResponse() {
  const headers: Record<string, string> = {};
  const res = {
    headersSent: false,
    writeHead: jest.fn(),
    setHeader: (name: string, value: string) => {
      headers[name] = value;
    },
  } as unknown as Response;
  return { res, headers };
}

describe('devOtpMiddleware', () => {
  it('adds the header when a code was issued during the request', () => {
    const { res, headers } = fakeResponse();
    devOtpMiddleware({} as Request, res, () => {
      recordDevOtp('123456');
      res.writeHead(200);
    });
    expect(headers[DEV_OTP_HEADER]).toBe('123456');
  });

  it('adds nothing when no code was issued', () => {
    const { res, headers } = fakeResponse();
    devOtpMiddleware({} as Request, res, () => {
      res.writeHead(200);
    });
    expect(headers).toEqual({});
  });

  it('ignores a code recorded outside a request', () => {
    expect(() => recordDevOtp('123456')).not.toThrow();
  });
});
