import { applyDecorators } from '@nestjs/common';
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { ApiErrors } from '../../common/swagger/api-error';
import { PricingConfigDto } from './dto/pricing.response';

/** OpenAPI docs for `PricingController`, one decorator per route. */

export const ApiGetPricingConfig = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Delivery prices',
      description: [
        'Guests may call it. With a Bearer token, a Light plan subscriber gets their plan rates in `standard` and `appliedPlan` is set. Express is never discounted.',
        '',
        'The nearest drop costs `firstDropPrice` once; each further drop costs `additionalDropIncrement`.',
      ].join('\n'),
    }),
    ApiOkResponse({ type: PricingConfigDto }),
    ApiErrors({ 401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'] }),
  );
