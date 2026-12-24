import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UploadedFiles,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { RequestUser } from '../../common/request-user';
import {
  ImageUploads,
  type UploadedParts,
} from '../../common/uploads/multipart';
import { DeliveryService } from '../orders/delivery.service';
import { DeliverDropDto, FailDropDto } from '../orders/dto/delivery.dto';
import { toRiderOrderResponse } from '../orders/dto/delivery.response';
import type { Order } from '../orders/entities/order.entity';
import type { RiderOrderResponse } from '../orders/orders.types';
import { DispatchService } from './dispatch/dispatch.service';
import { RiderLocationDto, SetRiderStatusDto } from './dto/rider.dto';
import {
  ApiAcceptOffer,
  ApiArrivedDrop,
  ApiArrivedPickup,
  ApiCurrentOrder,
  ApiDeclineOffer,
  ApiDeliverDrop,
  ApiFailDrop,
  ApiOpenOffers,
  ApiPickedUp,
  ApiReturnDrop,
  ApiRiderLocation,
  ApiRiderMe,
  ApiSetRiderStatus,
} from './riders.docs';
import { RidersService, toRiderAccount } from './riders.service';

/** Light Rider (provisional until that app is specced). */
@ApiTags('rider')
@Roles('RIDER')
@Controller('rider')
export class RidersController {
  constructor(
    private readonly riders: RidersService,
    private readonly dispatch: DispatchService,
    private readonly delivery: DeliveryService,
  ) {}

  @Get('me')
  @ApiRiderMe()
  async me(@CurrentUser() user: RequestUser) {
    return toRiderAccount(await this.riders.requireByUser(user.id));
  }

  @Post('status')
  @HttpCode(HttpStatus.OK)
  @ApiSetRiderStatus()
  setStatus(@CurrentUser() user: RequestUser, @Body() body: SetRiderStatusDto) {
    return this.riders.setStatus(user.id, body);
  }

  @Post('location')
  @HttpCode(HttpStatus.OK)
  @ApiRiderLocation()
  location(@CurrentUser() user: RequestUser, @Body() body: RiderLocationDto) {
    return this.riders.updateLocation(user.id, body);
  }

  @Get('offers')
  @ApiOpenOffers()
  offers(@CurrentUser() user: RequestUser) {
    return this.dispatch.openOffers(user.id);
  }

  @Post('offers/:id/accept')
  @HttpCode(HttpStatus.OK)
  @ApiAcceptOffer()
  accept(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.dispatch.accept(user.id, id);
  }

  @Post('offers/:id/decline')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiDeclineOffer()
  decline(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    return this.dispatch.decline(user.id, id);
  }

  @Get('orders/current')
  @ApiCurrentOrder()
  async current(@CurrentUser() user: RequestUser) {
    const rider = await this.riders.requireByUser(user.id);
    const order = await this.delivery.activeOrderOf(rider.id);
    return { order: order ? toRiderOrderResponse(order) : null };
  }

  @Post('orders/:id/arrived-pickup')
  @HttpCode(HttpStatus.OK)
  @ApiArrivedPickup()
  async arrivedAtPickup(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
  ) {
    const rider = await this.riders.requireByUser(user.id);
    return view(await this.delivery.arrivedAtPickup(rider.id, id));
  }

  @Post('orders/:id/picked-up')
  @HttpCode(HttpStatus.OK)
  @ApiPickedUp()
  async pickedUp(@CurrentUser() user: RequestUser, @Param('id') id: string) {
    const rider = await this.riders.requireByUser(user.id);
    return view(await this.delivery.pickedUp(rider.id, id));
  }

  @Post('orders/:id/stops/:stopId/arrived')
  @HttpCode(HttpStatus.OK)
  @ApiArrivedDrop()
  async arrivedAtDrop(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Param('stopId') stopId: string,
  ) {
    const rider = await this.riders.requireByUser(user.id);
    return view(await this.delivery.arrivedAtDrop(rider.id, id, stopId));
  }

  @Post('orders/:id/stops/:stopId/deliver')
  @HttpCode(HttpStatus.OK)
  @ImageUploads([{ name: 'podPhoto', maxCount: 1 }])
  @ApiDeliverDrop()
  async deliver(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Param('stopId') stopId: string,
    @Body() body: DeliverDropDto,
    @UploadedFiles() files?: UploadedParts,
  ) {
    const podPhoto = files?.podPhoto?.[0];
    if (!podPhoto) {
      throw new AppException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        ErrorCode.VALIDATION_ERROR,
        'Add a photo of the delivered package.',
        { fields: [{ field: 'podPhoto', message: 'Required' }] },
      );
    }
    const rider = await this.riders.requireByUser(user.id);
    return view(
      await this.delivery.deliver(rider.id, id, stopId, {
        otp: body.otp,
        receivedBy: body.receivedBy,
        podPhoto,
      }),
    );
  }

  @Post('orders/:id/stops/:stopId/fail')
  @HttpCode(HttpStatus.OK)
  @ApiFailDrop()
  async failDrop(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Param('stopId') stopId: string,
    @Body() body: FailDropDto,
  ) {
    const rider = await this.riders.requireByUser(user.id);
    return view(
      await this.delivery.failDrop(rider.id, id, stopId, body.reason),
    );
  }

  @Post('orders/:id/stops/:stopId/return')
  @HttpCode(HttpStatus.OK)
  @ApiReturnDrop()
  async returnDrop(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Param('stopId') stopId: string,
  ) {
    const rider = await this.riders.requireByUser(user.id);
    return view(await this.delivery.returnDrop(rider.id, id, stopId));
  }
}

const view = (order: Order): RiderOrderResponse => toRiderOrderResponse(order);
