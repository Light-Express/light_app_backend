import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { RequestUser } from '../../common/request-user';
import { ValidatePromoDto } from './dto/promo.dto';
import { ApiValidatePromo } from './promos.docs';
import { PromosService } from './promos.service';

@ApiTags('promos')
@Controller('promos')
export class PromosController {
  constructor(private readonly promos: PromosService) {}

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  @ApiValidatePromo()
  validate(@CurrentUser() user: RequestUser, @Body() body: ValidatePromoDto) {
    return this.promos.validate(body.code, body.subtotal, user.id);
  }
}
