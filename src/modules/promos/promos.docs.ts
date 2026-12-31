import { applyDecorators } from '@nestjs/common';
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { ApiErrors } from '../../common/swagger/api-error';
import { PromoValidationDto } from './dto/promo.response';

/** OpenAPI docs for `PromosController`, one decorator per route. */

export const ApiValidatePromo = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Check a promo code against a subtotal',
      description: [
        'Always 200: a code that does not apply is `{ valid: false, reason }`, with one of:',
        '- `That code is not valid.`',
        '- `That code has expired.`',
        '- `Spend at least ₦2,000 to use this code.`',
        '- `You have already used this code.`',
        '',
        'Checking does not use the code up; it is used when an order is placed.',
      ].join('\n'),
    }),
    ApiOkResponse({ type: PromoValidationDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      422: ['VALIDATION_ERROR'],
    }),
  );
