import { applyDecorators, HttpStatus } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiResponse } from '@nestjs/swagger';
import type { ErrorCode } from '../errors/error-codes';

/** The error body every endpoint returns (see `AppException`). */
export class ApiErrorDto {
  @ApiProperty({
    type: String,
    example: 'VALIDATION_ERROR',
    description: 'Machine-readable; the apps branch on it',
  })
  code: string;

  @ApiProperty({ type: String, example: 'Enter a valid email address' })
  message: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    example: {
      fields: [{ field: 'email', message: 'Enter a valid email address' }],
    },
    description:
      '422: `fields[]`. 429 and OTP locks: `retryAfterSeconds`. Otherwise varies by code.',
  })
  details?: Record<string, unknown>;
}

const reason: Partial<Record<HttpStatus, string>> = {
  [HttpStatus.BAD_REQUEST]: 'Bad request',
  [HttpStatus.UNAUTHORIZED]: 'Missing, invalid or expired token',
  [HttpStatus.FORBIDDEN]: 'Not allowed',
  [HttpStatus.NOT_FOUND]: 'Not found',
  [HttpStatus.CONFLICT]: 'Conflict',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'Unsupported media type',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'Validation failed',
  [HttpStatus.TOO_MANY_REQUESTS]: 'Too many requests',
};

/**
 * Documents error responses and the codes each can carry, e.g.
 * `@ApiErrors({ 409: ['EMAIL_TAKEN'], 422: ['VALIDATION_ERROR'] })`.
 */
export const ApiErrors = (errors: Partial<Record<HttpStatus, ErrorCode[]>>) =>
  applyDecorators(
    ...Object.entries(errors).map(([status, codes]) =>
      ApiResponse({
        status: Number(status),
        type: ApiErrorDto,
        description: `${reason[Number(status) as HttpStatus] ?? 'Error'}: ${codes!
          .map((code) => `\`${code}\``)
          .join(', ')}`,
      }),
    ),
  );
