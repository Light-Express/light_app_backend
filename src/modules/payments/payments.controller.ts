import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { RequestUser } from '../../common/request-user';
import { OrdersService } from '../orders/orders.service';
import { VerifyPaymentDto } from './dto/payments.dto';
import { ApiVerifyPayment } from './payments.docs';
import { PaymentsService } from './payments.service';
import type { VerifyPaymentResponse } from './payments.types';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly orders: OrdersService,
  ) {}

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @ApiVerifyPayment()
  async verify(
    @CurrentUser() user: RequestUser,
    @Body() body: VerifyPaymentDto,
  ): Promise<VerifyPaymentResponse> {
    const payment = await this.payments.verify(user.id, body.reference);
    if (payment.kind !== 'DELIVERY' || !payment.orderId) {
      return { status: payment.status };
    }
    const order = await this.orders.get(user.id, payment.orderId);
    return { status: payment.status, order };
  }
}
