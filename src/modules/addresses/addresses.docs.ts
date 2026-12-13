import { applyDecorators } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { ApiErrors } from '../../common/swagger/api-error';
import { SavedAddressDto } from './dto/address.response';

/** OpenAPI docs for `AddressesController`, one decorator per route. */

export const ApiListAddresses = () =>
  applyDecorators(
    ApiOperation({ summary: 'Saved addresses, oldest first' }),
    ApiOkResponse({ type: SavedAddressDto, isArray: true }),
    ApiErrors({ 401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'] }),
  );

export const ApiCreateAddress = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Save an address',
      description:
        'At most 20 per user. `customLabel` is kept only when `label` is `Other`.',
    }),
    ApiCreatedResponse({ type: SavedAddressDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      409: ['TOO_MANY_ADDRESSES'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiUpdateAddress = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Edit a saved address',
      description: [
        'Send only what changes. `null` clears `customLabel`, `notes` or `placeId`.',
        '',
        'A new location is sent whole (`address`, `lat`, `lng`); the old `placeId` is dropped unless a new one is sent.',
      ].join('\n'),
    }),
    ApiOkResponse({ type: SavedAddressDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      404: ['NOT_FOUND'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiDeleteAddress = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Delete a saved address',
      description:
        'Idempotent: an address that is already gone also answers 204. Past orders keep their copy.',
    }),
    ApiNoContentResponse({ description: 'Deleted' }),
    ApiErrors({ 401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'] }),
  );
