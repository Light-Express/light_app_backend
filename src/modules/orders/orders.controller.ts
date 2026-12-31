import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UploadedFiles,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { RequestUser } from '../../common/request-user';
import {
  ImageUploads,
  type UploadedParts,
} from '../../common/uploads/multipart';
import {
  AppFeedbackDto,
  CancelOrderDto,
  CreateOrderDto,
  ListOrdersQueryDto,
  QuoteRequestDto,
  RateOrderDto,
} from './dto/order.dto';
import {
  ApiAppFeedback,
  ApiCancelOrder,
  ApiCreateOrder,
  ApiGetOrder,
  ApiListOrders,
  ApiQuote,
  ApiRateOrder,
} from './orders.docs';
import { OrdersService } from './orders.service';
import { QuotesService } from './quotes.service';

@ApiTags('orders')
@Roles('CUSTOMER')
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly quotes: QuotesService,
  ) {}

  @Post('quote')
  @HttpCode(HttpStatus.OK)
  @ApiQuote()
  quote(@CurrentUser() user: RequestUser, @Body() body: QuoteRequestDto) {
    return this.quotes.quote(user.id, body);
  }

  @Post()
  @ImageUploads([{ name: 'packagePhoto', maxCount: 1 }])
  @ApiCreateOrder()
  create(
    @CurrentUser() user: RequestUser,
    @Body() body: CreateOrderDto,
    @UploadedFiles() files?: UploadedParts,
  ) {
    return this.orders.create(user.id, body, files?.packagePhoto?.[0]);
  }

  @Get()
  @ApiListOrders()
  list(@CurrentUser() user: RequestUser, @Query() query: ListOrdersQueryDto) {
    return this.orders.list(user.id, query);
  }

  @Get(':id')
  @ApiGetOrder()
  get(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.orders.get(user.id, id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiCancelOrder()
  cancel(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() body: CancelOrderDto,
  ) {
    return this.orders.cancel(user.id, id, body.reason);
  }

  @Post(':id/rating')
  @HttpCode(HttpStatus.OK)
  @ApiRateOrder()
  rate(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() body: RateOrderDto,
  ) {
    return this.orders.rate(user.id, id, body);
  }

  @Post(':id/app-feedback')
  @HttpCode(HttpStatus.OK)
  @ApiAppFeedback()
  appFeedback(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() body: AppFeedbackDto,
  ) {
    return this.orders.sendAppFeedback(user.id, id, body);
  }
}
