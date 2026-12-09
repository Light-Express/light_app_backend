import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpStatus,
  Patch,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OkResponseDto } from '../../common/dto/responses';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { RequestUser } from '../../common/request-user';
import { ApiErrors } from '../../common/swagger/api-error';
import { PendingEmailDto } from '../auth/dto/auth.response';
import { UserResponseDto } from '../users/user.response';
import { AccountService } from './account.service';
import { DeleteMeDto, UpdateMeDto } from './dto/account.dto';

@ApiTags('account')
@ApiExtraModels(UserResponseDto, PendingEmailDto, OkResponseDto)
@Controller('me')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get()
  @ApiOperation({ summary: 'The signed-in user' })
  @ApiOkResponse({ type: UserResponseDto })
  @ApiErrors({ 401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'] })
  me(@CurrentUser() user: RequestUser) {
    return this.account.me(user.id);
  }

  @Patch()
  @ApiOperation({
    summary: 'Update the profile, password, email or theme',
    description: [
      'Send one kind of change at a time:',
      '- `fullName` / `phone` / `themePref` / `cancelDeletion` → the updated user',
      '- `currentPassword` + `newPassword` → `{ ok: true }`, other devices are signed out',
      '- `newEmail` → `{ pendingEmail }`; confirm with POST /auth/verify-email (purpose `CHANGE_EMAIL`)',
      '',
      'Avatar upload (multipart) is not available yet: `415 UPLOADS_UNAVAILABLE`.',
    ].join('\n'),
  })
  @ApiConsumes('application/json')
  @ApiBody({ type: UpdateMeDto })
  @ApiOkResponse({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(UserResponseDto) },
        { $ref: getSchemaPath(PendingEmailDto) },
        { $ref: getSchemaPath(OkResponseDto) },
      ],
    },
  })
  @ApiErrors({
    400: ['WRONG_PASSWORD'],
    401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
    409: ['EMAIL_TAKEN'],
    415: ['UPLOADS_UNAVAILABLE'],
    422: ['VALIDATION_ERROR'],
    429: ['OTP_COOLDOWN', 'OTP_LOCKED'],
  })
  update(
    @CurrentUser() user: RequestUser,
    @Body() body: UpdateMeDto,
    @Headers('content-type') contentType?: string,
  ) {
    // A multipart body is not parsed yet and would otherwise look like "no changes".
    if (contentType?.startsWith('multipart/')) {
      throw new AppException(
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        ErrorCode.UPLOADS_UNAVAILABLE,
        'Photo uploads are not available yet. Save without a new photo.',
      );
    }
    return this.account.update(user, body);
  }

  @Delete()
  @ApiOperation({
    summary: 'Schedule account deletion',
    description:
      'Starts a 30-day grace period. Cancel with PATCH /me `{ cancelDeletion: true }`.',
  })
  @ApiOkResponse({
    type: UserResponseDto,
    description: 'The user, with `deletionScheduledFor` set',
  })
  @ApiErrors({
    400: ['WRONG_PASSWORD'],
    401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
    422: ['VALIDATION_ERROR'],
  })
  remove(@CurrentUser() user: RequestUser, @Body() body: DeleteMeDto) {
    return this.account.scheduleDeletion(user.id, body);
  }
}
