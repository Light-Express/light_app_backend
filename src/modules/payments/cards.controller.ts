import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { RequestUser } from '../../common/request-user';
import { CardsService } from './cards.service';
import { ApiDeleteCard, ApiListCards } from './payments.docs';

@ApiTags('payments')
@Controller('me/cards')
export class CardsController {
  constructor(private readonly cards: CardsService) {}

  @Get()
  @ApiListCards()
  list(@CurrentUser() user: RequestUser) {
    return this.cards.list(user.id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDeleteCard()
  remove(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.cards.remove(user.id, id);
  }
}
