import { applyDecorators } from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  getSchemaPath,
} from '@nestjs/swagger';
import { OkResponseDto } from '../../common/dto/responses';
import { ApiErrors } from '../../common/swagger/api-error';
import { PendingEmailDto } from '../auth/dto/auth.response';
import { UserResponseDto } from '../users/user.response';
import { UpdateMeDto } from './dto/account.dto';

/** OpenAPI docs for `AccountController`, one decorator per route. */

export const ApiGetMe = () =>
  applyDecorators(
    ApiOperation({ summary: 'The signed-in user' }),
    ApiOkResponse({ type: UserResponseDto }),
    ApiErrors({ 401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'] }),
  );

export const ApiUpdateMe = () =>
  applyDecorators(
    // Registers the schemas that the `oneOf` below points to.
    ApiExtraModels(UserResponseDto, PendingEmailDto, OkResponseDto),
    ApiOperation({
      summary: 'Update the profile, password, email or theme',
      description: [
        'Send one kind of change at a time:',
        '- `fullName` / `phone` / `themePref` / `cancelDeletion` → the updated user',
        '- `currentPassword` + `newPassword` → `{ ok: true }`, other devices are signed out',
        '- `newEmail` → `{ pendingEmail }`; confirm with POST /auth/verify-email (purpose `CHANGE_EMAIL`)',
        '',
        'Avatar upload (multipart) is not available yet: `415 UPLOADS_UNAVAILABLE`.',
      ].join('\n'),
    }),
    ApiConsumes('application/json'),
    ApiBody({ type: UpdateMeDto }),
    ApiOkResponse({
      schema: {
        oneOf: [
          { $ref: getSchemaPath(UserResponseDto) },
          { $ref: getSchemaPath(PendingEmailDto) },
          { $ref: getSchemaPath(OkResponseDto) },
        ],
      },
    }),
    ApiErrors({
      400: ['WRONG_PASSWORD'],
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      409: ['EMAIL_TAKEN'],
      415: ['UPLOADS_UNAVAILABLE'],
      422: ['VALIDATION_ERROR'],
      429: ['OTP_COOLDOWN', 'OTP_LOCKED'],
    }),
  );

export const ApiDeleteMe = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Schedule account deletion',
      description:
        'Starts a 30-day grace period. Cancel with PATCH /me `{ cancelDeletion: true }`.',
    }),
    ApiOkResponse({
      type: UserResponseDto,
      description: 'The user, with `deletionScheduledFor` set',
    }),
    ApiErrors({
      400: ['WRONG_PASSWORD'],
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      409: ['ACTIVE_ORDER'],
      422: ['VALIDATION_ERROR'],
    }),
  );
