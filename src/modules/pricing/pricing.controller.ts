import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OptionalAuth } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { RequestUser } from '../../common/request-user';
import { ApiGetPricingConfig } from './pricing.docs';
import { PricingService } from './pricing.service';

@ApiTags('pricing')
@Controller('pricing')
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  /** No HTTP cache header: the answer is personal and changes when a subscription does. */
  @Get('config')
  @OptionalAuth()
  @ApiGetPricingConfig()
  config(@CurrentUser() user?: RequestUser) {
    return this.pricing.effectivePricing(user?.id);
  }
}
