import { applyDecorators } from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { ApiErrors } from '../../common/swagger/api-error';
import { SavedCardDto, VerifyPaymentResultDto } from './dto/payments.response';

/** OpenAPI docs for the payments and saved-card controllers, one decorator per route. */

export const ApiVerifyPayment = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Check a payment after the checkout closes',
      description: [
        'Asks Paystack and settles the payment. A saved-card payment is charged here, once.',
        'Only `SUCCESS` means paid; `INITIATED`, `FAILED` or `ABANDONED` let the user try',
        'again with the same checkout. Safe to call more than once.',
      ].join(' '),
    }),
    ApiOkResponse({ type: VerifyPaymentResultDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      404: ['PAYMENT_NOT_FOUND'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiListCards = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Saved cards, oldest first',
      description:
        'A card is saved when a payment made with `saveCard` succeeds, and only while the server has saved cards switched on (`SAVE_CARDS_ENABLED`, off for now).',
    }),
    ApiOkResponse({ type: SavedCardDto, isArray: true }),
    ApiErrors({ 401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'] }),
  );

export const ApiDeleteCard = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Remove a saved card',
      description: 'Removing a card that is already gone also returns 204.',
    }),
    ApiNoContentResponse(),
    ApiErrors({ 401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'] }),
  );
