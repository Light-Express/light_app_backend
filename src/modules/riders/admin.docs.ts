import { applyDecorators } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { ApiErrors } from '../../common/swagger/api-error';
import {
  AdminOrderDto,
  AdminOrderPageDto,
} from '../orders/dto/delivery.response';
import { RiderAccountDto, RiderAccountPageDto } from './dto/rider.response';

/**
 * OpenAPI docs for the admin controllers (Light Admin, provisional until that app is specced),
 * one decorator per route.
 */

export const ApiAdminListOrders = () =>
  applyDecorators(
    ApiOperation({ summary: 'Every order, newest first, 20 a page' }),
    ApiOkResponse({ type: AdminOrderPageDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiAdminGetOrder = () =>
  applyDecorators(
    ApiOperation({ summary: 'One order with its customer' }),
    ApiOkResponse({ type: AdminOrderDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
    }),
  );

export const ApiAdminAssign = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Give an order to a rider',
      description:
        'From SEARCHING_RIDER or UNASSIGNED, to any rider not on another delivery (online or not).',
    }),
    ApiOkResponse({ type: AdminOrderDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
      409: ['RIDER_BUSY', 'OFFER_UNAVAILABLE', 'CONFLICT'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiAdminCancel = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Cancel for the customer',
      description:
        'Any order not finished, even in transit. `fee` (default 0) is kept out of what was paid. With a fee, a customer on a Light plan gets the rest as Light Credit; otherwise the card part is refunded.',
    }),
    ApiOkResponse({ type: AdminOrderDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
      409: ['CANCEL_NOT_ALLOWED', 'CONFLICT'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiAdminEditDrop = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Fix a drop after payment',
      description:
        'Only drops the rider has not reached. Send only what changes; a new place needs `address`, `lat` and `lng` together. Prices stay as paid. A new phone number gets the delivery code by SMS.',
    }),
    ApiOkResponse({ type: AdminOrderDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
      409: ['CONFLICT'],
      422: ['VALIDATION_ERROR', 'OUT_OF_SERVICE_AREA'],
    }),
  );

export const ApiAdminUnlockCode = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Let the rider try the delivery code again',
      description:
        'After 5 wrong codes a drop is locked (429 `OTP_LOCKED` for the rider).',
    }),
    ApiNoContentResponse(),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
    }),
  );

export const ApiAdminListRiders = () =>
  applyDecorators(
    ApiOperation({ summary: 'Riders: online first, then busy, then offline' }),
    ApiOkResponse({ type: RiderAccountPageDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiAdminCreateRider = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Add a rider',
      description:
        'Creates the rider login (role RIDER, email already trusted) and profile. The rider starts OFFLINE.',
    }),
    ApiCreatedResponse({ type: RiderAccountDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      409: ['EMAIL_TAKEN'],
      422: ['VALIDATION_ERROR'],
    }),
  );
