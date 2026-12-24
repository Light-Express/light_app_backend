import { applyDecorators } from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
} from '@nestjs/swagger';
import { ApiErrors } from '../../common/swagger/api-error';
import { RiderOrderDto } from '../orders/dto/delivery.response';
import {
  LocationResultDto,
  OfferDto,
  RiderAccountDto,
  RiderStatusDto,
} from './dto/rider.response';

/**
 * OpenAPI docs for `RidersController` (Light Rider, provisional until that app is specced), one
 * decorator per route.
 */

export class CurrentRiderOrderDto {
  @ApiProperty({ type: RiderOrderDto, nullable: true })
  order: RiderOrderDto | null;
}

/** A delivery step: the rider's order comes back as it is now. */
const step = (summary: string, description: string) =>
  applyDecorators(
    ApiOperation({ summary, description }),
    ApiOkResponse({ type: RiderOrderDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
      409: ['CONFLICT', 'STOP_OUT_OF_ORDER'],
    }),
  );

export const ApiRiderMe = () =>
  applyDecorators(
    ApiOperation({ summary: 'The signed-in rider' }),
    ApiOkResponse({ type: RiderAccountDto }),
    ApiErrors({ 401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'], 403: ['FORBIDDEN'] }),
  );

export const ApiSetRiderStatus = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Go online or offline',
      description: 'A rider on a delivery stays BUSY and cannot go offline.',
    }),
    ApiOkResponse({ type: RiderStatusDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      409: ['RIDER_BUSY'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiRiderLocation = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Report the current location',
      description:
        'About every 5 s on a delivery. Riders not seen for 60 s get no requests. On a delivery the ETA to the next stop is returned and sent to the customer.',
    }),
    ApiOkResponse({ type: LocationResultDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      409: ['NO_ACTIVE_ORDER'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiOpenOffers = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Delivery requests waiting for an answer',
      description: 'Each request is open for 30 s, to one rider at a time.',
    }),
    ApiOkResponse({ type: OfferDto, isArray: true }),
    ApiErrors({ 401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'], 403: ['FORBIDDEN'] }),
  );

export const ApiAcceptOffer = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Take a delivery',
      description:
        'The order is now yours (RIDER_ASSIGNED) and the customer is told.',
    }),
    ApiOkResponse({ type: RiderOrderDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
      409: ['OFFER_UNAVAILABLE', 'RIDER_BUSY', 'CONFLICT'],
    }),
  );

export const ApiDeclineOffer = () =>
  applyDecorators(
    ApiOperation({ summary: 'Turn a delivery down; the next rider is asked' }),
    ApiNoContentResponse(),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
    }),
  );

export const ApiCurrentOrder = () =>
  applyDecorators(
    ApiOperation({
      summary: 'The delivery you are on',
      description:
        '`order` is null between deliveries. Delivery codes are never included.',
    }),
    ApiOkResponse({ type: CurrentRiderOrderDto }),
    ApiErrors({ 401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'], 403: ['FORBIDDEN'] }),
  );

export const ApiArrivedPickup = () =>
  step('Arrived at the pickup', 'RIDER_ASSIGNED → AT_PICKUP.');

export const ApiPickedUp = () =>
  step('Package picked up', 'AT_PICKUP → IN_TRANSIT; drop 1 becomes EN_ROUTE.');

export const ApiArrivedDrop = () =>
  step(
    'Arrived at a drop',
    'The drop you are on: EN_ROUTE → ARRIVED. Drops go in order.',
  );

export const ApiDeliverDrop = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Hand over a drop',
      description: [
        '`multipart/form-data`: the JSON in a `payload` part (`otp`, `receivedBy?`) and a',
        '`podPhoto` image (5 MB), required. The code is the one the recipient got by SMS.',
        'A wrong code is 422 with the tries left; the 5th wrong one locks the drop (429)',
        'until support unlocks it. The next drop starts; after the last, the order completes.',
      ].join(' '),
    }),
    ApiConsumes('multipart/form-data'),
    ApiBody({
      schema: {
        type: 'object',
        required: ['payload', 'podPhoto'],
        properties: {
          payload: {
            type: 'string',
            example: '{"otp":"123456","receivedBy":"Chidi Okon"}',
          },
          podPhoto: { type: 'string', format: 'binary' },
        },
      },
    }),
    ApiOkResponse({ type: RiderOrderDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
      409: ['CONFLICT', 'STOP_OUT_OF_ORDER'],
      413: ['FILE_TOO_LARGE'],
      422: ['VALIDATION_ERROR', 'INVALID_DELIVERY_OTP'],
      429: ['OTP_LOCKED'],
    }),
  );

export const ApiFailDrop = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Could not deliver a drop',
      description:
        'The drop you are on → FAILED, with a reason. The next drop starts; the order ends PARTIALLY_COMPLETED.',
    }),
    ApiOkResponse({ type: RiderOrderDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      403: ['FORBIDDEN'],
      404: ['NOT_FOUND'],
      409: ['CONFLICT', 'STOP_OUT_OF_ORDER'],
      422: ['VALIDATION_ERROR'],
    }),
  );

export const ApiReturnDrop = () =>
  step(
    'Package of a failed drop is back with the sender',
    'FAILED → RETURNED.',
  );
