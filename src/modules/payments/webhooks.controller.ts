import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../../common/decorators/auth.decorators';
import { PaystackWebhookService } from './paystack-webhook.service';

/** Paystack calls this; the app never does. Checked by signature, not by token. */
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly paystack: PaystackWebhookService) {}

  @Post('paystack')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiExcludeEndpoint()
  async paystackEvent(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-paystack-signature') signature?: string,
  ): Promise<void> {
    await this.paystack.handle(req.rawBody, signature);
  }
}
