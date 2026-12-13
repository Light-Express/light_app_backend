import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpStatus,
  Patch,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { RequestUser } from '../../common/request-user';
import { ApiDeleteMe, ApiGetMe, ApiUpdateMe } from './account.docs';
import { AccountService } from './account.service';
import { DeleteMeDto, UpdateMeDto } from './dto/account.dto';

@ApiTags('account')
@Controller('me')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get()
  @ApiGetMe()
  me(@CurrentUser() user: RequestUser) {
    return this.account.me(user.id);
  }

  @Patch()
  @ApiUpdateMe()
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
  @ApiDeleteMe()
  remove(@CurrentUser() user: RequestUser, @Body() body: DeleteMeDto) {
    return this.account.scheduleDeletion(user.id, body);
  }
}
