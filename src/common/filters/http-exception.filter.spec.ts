import {
  ArgumentsHost,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { jest } from '@jest/globals';
import { AppException } from '../errors/app.exception';
import { ErrorCode } from '../errors/error-codes';
import { HttpExceptionFilter } from './http-exception.filter';

function run(exception: unknown) {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;
  new HttpExceptionFilter().catch(exception, host);
  return { status, json };
}

describe('HttpExceptionFilter', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('keeps the code and details of an AppException', () => {
    const { status, json } = run(
      new AppException(
        HttpStatus.TOO_MANY_REQUESTS,
        ErrorCode.OTP_LOCKED,
        'Too many wrong codes.',
        { retryAfterSeconds: 900 },
      ),
    );
    expect(status).toHaveBeenCalledWith(429);
    expect(json).toHaveBeenCalledWith({
      code: 'OTP_LOCKED',
      message: 'Too many wrong codes.',
      details: { retryAfterSeconds: 900 },
    });
  });

  it('gives built-in exceptions a code', () => {
    const { json } = run(new NotFoundException('Order not found.'));
    expect(json).toHaveBeenCalledWith({
      code: 'NOT_FOUND',
      message: 'Order not found.',
    });
  });

  it('hides unexpected errors', () => {
    const { status, json } = run(new Error('password=hunter2'));
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong. Please try again.',
    });
  });
});
