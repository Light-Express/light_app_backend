import { applyDecorators } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { MessageResponseDto, OkResponseDto } from '../../common/dto/responses';
import { ApiErrors } from '../../common/swagger/api-error';
import { AuthSessionDto, RegisteredDto, TokensDto } from './dto/auth.response';

/** OpenAPI docs for `AuthController`, one decorator per route. */

export const ApiRegister = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Create an account',
      description:
        'Emails a 6-digit verification code. Confirm with POST /auth/verify-email.',
    }),
    ApiCreatedResponse({ type: RegisteredDto }),
    ApiErrors({
      409: ['EMAIL_TAKEN'],
      422: ['VALIDATION_ERROR'],
      429: ['OTP_COOLDOWN', 'OTP_LOCKED', 'RATE_LIMITED'],
    }),
  );

export const ApiVerifyEmail = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Verify an email code and start a session',
      description:
        'Purpose `VERIFY` (default) after sign-up, or `CHANGE_EMAIL` (Bearer token required) to confirm a new address.',
    }),
    ApiOkResponse({ type: AuthSessionDto }),
    ApiErrors({
      400: ['OTP_INVALID', 'OTP_EXPIRED'],
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      422: ['VALIDATION_ERROR'],
      429: ['OTP_LOCKED'],
    }),
  );

export const ApiResendOtp = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Send a new code',
      description:
        'One code per minute. `CHANGE_EMAIL` requires a Bearer token. Answers the same whether or not the account exists.',
    }),
    ApiOkResponse({ type: MessageResponseDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      422: ['VALIDATION_ERROR'],
      429: ['OTP_COOLDOWN', 'OTP_LOCKED', 'RATE_LIMITED'],
    }),
  );

export const ApiLogin = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Log in with email and password',
      description:
        'An unverified account gets `EMAIL_NOT_VERIFIED` and a new code is emailed.',
    }),
    ApiOkResponse({ type: AuthSessionDto }),
    ApiErrors({
      401: ['INVALID_CREDENTIALS'],
      403: ['EMAIL_NOT_VERIFIED'],
      422: ['VALIDATION_ERROR'],
      429: ['RATE_LIMITED'],
    }),
  );

export const ApiRequestLoginOtp = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Email a login code',
      description: 'Answers the same whether or not the account exists.',
    }),
    ApiOkResponse({ type: MessageResponseDto }),
    ApiErrors({ 422: ['VALIDATION_ERROR'], 429: ['RATE_LIMITED'] }),
  );

export const ApiVerifyLoginOtp = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Log in with an emailed code',
      description: 'Codes last 10 minutes; 5 wrong tries lock for 15 minutes.',
    }),
    ApiOkResponse({ type: AuthSessionDto }),
    ApiErrors({
      400: ['OTP_INVALID', 'OTP_EXPIRED'],
      422: ['VALIDATION_ERROR'],
      429: ['OTP_LOCKED'],
    }),
  );

export const ApiForgotPassword = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Email a password reset code',
      description: 'Answers the same whether or not the account exists.',
    }),
    ApiOkResponse({ type: MessageResponseDto }),
    ApiErrors({ 422: ['VALIDATION_ERROR'], 429: ['RATE_LIMITED'] }),
  );

export const ApiResetPassword = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Set a new password with a reset code',
      description: 'Signs out every device.',
    }),
    ApiOkResponse({ type: OkResponseDto }),
    ApiErrors({
      400: ['OTP_INVALID', 'OTP_EXPIRED'],
      422: ['VALIDATION_ERROR'],
      429: ['OTP_LOCKED'],
    }),
  );

export const ApiRefresh = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Exchange a refresh token for new tokens',
      description:
        'The refresh token rotates. Reusing an old one (after a 30 s grace) ends the session.',
    }),
    ApiOkResponse({ type: TokensDto }),
    ApiErrors({ 401: ['INVALID_REFRESH'], 422: ['VALIDATION_ERROR'] }),
  );

export const ApiLogout = () =>
  applyDecorators(
    ApiOperation({ summary: 'Log out this device or all devices' }),
    ApiNoContentResponse({ description: 'Logged out' }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      422: ['VALIDATION_ERROR'],
    }),
  );
