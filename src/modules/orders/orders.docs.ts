import { applyDecorators } from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  getSchemaPath,
} from '@nestjs/swagger';
import { OkResponseDto } from '../../common/dto/responses';
import { ApiErrors } from '../../common/swagger/api-error';
import { CreateOrderDto } from './dto/order.dto';
import {
  CreateOrderResultDto,
  OrderDto,
  OrderPageDto,
  QuoteDto,
} from './dto/order.response';

/** OpenAPI docs for `OrdersController`, one decorator per route. */

export const ApiQuote = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Price a trip',
      description: [
        'Drops are sorted nearest first; the first costs `firstDropPrice`, each other one',
        '`additionalDropIncrement`. A promo code that does not apply gives no discount.',
        'The quote is valid for 10 minutes and can be used for one order.',
      ].join(' '),
    }),
    ApiOkResponse({ type: QuoteDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      422: [
        'VALIDATION_ERROR',
        'NO_DROPOFFS',
        'MAX_DROPS_EXCEEDED',
        'OUT_OF_SERVICE_AREA',
        'DROP_SAME_AS_PICKUP',
      ],
    }),
  );

export const ApiCreateOrder = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Place an order from a quote',
      description: [
        'JSON, or `multipart/form-data` with the JSON in a `payload` part and an optional',
        '`packagePhoto` image (5 MB). Photos are not stored yet; the order still goes ahead.',
        '',
        '- `PAYSTACK` / `SAVED_CARD`: `payment` holds the checkout; the order is activated when',
        '  the payment succeeds.',
        '- `CREDIT`: Light Credit first; `payment` is the Paystack checkout for any remainder.',
        '- `PAY_ON_DELIVERY` (when enabled), or nothing left to pay: active at once, `payment: null`.',
      ].join('\n'),
    }),
    ApiConsumes('application/json', 'multipart/form-data'),
    ApiExtraModels(CreateOrderDto),
    ApiBody({
      schema: {
        oneOf: [
          { $ref: getSchemaPath(CreateOrderDto) },
          {
            type: 'object',
            required: ['payload'],
            properties: {
              payload: {
                type: 'string',
                description: 'The JSON body as text',
              },
              packagePhoto: { type: 'string', format: 'binary' },
            },
          },
        ],
      },
    }),
    ApiCreatedResponse({ type: CreateOrderResultDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN', 'NOT_SUBSCRIBED', 'PAY_ON_DELIVERY_DISABLED'],
      410: ['QUOTE_EXPIRED'],
      413: ['FILE_TOO_LARGE'],
      422: ['VALIDATION_ERROR', 'INVALID_SCHEDULE', 'INSUFFICIENT_CREDIT'],
      503: ['PAYMENTS_UNAVAILABLE'],
    }),
  );

export const ApiListOrders = () =>
  applyDecorators(
    ApiOperation({
      summary: 'My orders, newest first, 10 a page',
      description:
        '`active` (default): from payment to delivery; `scheduled`; `completed` (also partly); `cancelled`; `all`.',
    }),
    ApiOkResponse({ type: OrderPageDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiGetOrder = () =>
  applyDecorators(
    ApiOperation({
      summary: 'One order, with stops, timeline and delivery codes',
    }),
    ApiOkResponse({ type: OrderDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
    }),
  );

export const ApiCancelOrder = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Cancel an order',
      description: [
        'Free until a rider is assigned; then the cancellation fee is kept out of what was paid.',
        'With a fee, a customer on a Light plan gets the rest as Light Credit (`creditReturned`);',
        'otherwise the card part is refunded (`refund`). Refused once the package is picked up.',
        'Cancelling an already cancelled order returns it unchanged.',
      ].join(' '),
    }),
    ApiOkResponse({ type: OrderDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
      409: ['CANCEL_NOT_ALLOWED', 'CONFLICT'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiRateOrder = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Rate the rider',
      description: 'Once, within 7 days of a completed delivery.',
    }),
    ApiOkResponse({ type: OkResponseDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
      409: ['ALREADY_RATED', 'RATING_WINDOW_CLOSED', 'CONFLICT'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiAppFeedback = () =>
  applyDecorators(
    ApiOperation({ summary: 'Feedback about the app, once per order' }),
    ApiOkResponse({ type: OkResponseDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
      409: ['ALREADY_SENT'],
      422: ['VALIDATION_ERROR'],
    }),
  );
