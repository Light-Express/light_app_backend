import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/auth.decorators';
import { DeliveryService } from '../orders/delivery.service';
import {
  AdminOrdersQueryDto,
  EditDropDto,
  SupportCancelDto,
} from '../orders/dto/delivery.dto';
import { OrdersAdminService } from '../orders/orders-admin.service';
import {
  ApiAdminAssign,
  ApiAdminCancel,
  ApiAdminEditDrop,
  ApiAdminGetOrder,
  ApiAdminListOrders,
  ApiAdminUnlockCode,
} from './admin.docs';
import { DispatchService } from './dispatch/dispatch.service';
import { AssignRiderDto } from './dto/rider.dto';

/** Light Admin's order routes (minimal and provisional until that app is specced). */
@ApiTags('admin')
@Roles('ADMIN')
@Controller('admin/orders')
export class AdminOrdersController {
  constructor(
    private readonly orders: OrdersAdminService,
    private readonly dispatch: DispatchService,
    private readonly delivery: DeliveryService,
  ) {}

  @Get()
  @ApiAdminListOrders()
  list(@Query() query: AdminOrdersQueryDto) {
    return this.orders.list(query);
  }

  @Get(':id')
  @ApiAdminGetOrder()
  get(@Param('id') id: string) {
    return this.orders.get(id);
  }

  @Post(':id/assign')
  @HttpCode(HttpStatus.OK)
  @ApiAdminAssign()
  async assign(@Param('id') id: string, @Body() body: AssignRiderDto) {
    await this.dispatch.assignByAdmin(id, body.riderId);
    return this.orders.get(id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiAdminCancel()
  cancel(@Param('id') id: string, @Body() body: SupportCancelDto) {
    return this.orders.cancel(id, body);
  }

  @Patch(':id/stops/:stopId')
  @ApiAdminEditDrop()
  editDrop(
    @Param('id') id: string,
    @Param('stopId') stopId: string,
    @Body() body: EditDropDto,
  ) {
    return this.orders.editDrop(id, stopId, body);
  }

  @Post(':id/stops/:stopId/unlock-code')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiAdminUnlockCode()
  unlockCode(@Param('id') id: string, @Param('stopId') stopId: string) {
    return this.delivery.unlockDeliveryCode(id, stopId);
  }
}
