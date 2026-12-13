import { applyDecorators } from '@nestjs/common';
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { ApiErrors } from '../../common/swagger/api-error';
import {
  AutocompleteResponseDto,
  ReverseResponseDto,
} from './dto/places.response';

/** OpenAPI docs for `PlacesController`, one decorator per route. */

export const ApiAutocomplete = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Search addresses in the service area',
      description: [
        'Results come with coordinates, so no second call is needed.',
        '',
        'Fewer than 2 characters, or a provider failure, returns `{ predictions: [] }`, never an error. Cached for 5 minutes. 30 requests per minute per user (shared with /places/reverse).',
      ].join('\n'),
    }),
    ApiOkResponse({ type: AutocompleteResponseDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      422: ['VALIDATION_ERROR'],
      429: ['RATE_LIMITED'],
    }),
  );

export const ApiReverse = () =>
  applyDecorators(
    ApiOperation({
      summary: 'Address of a map pin or GPS position',
      description:
        'Returns the coordinates sent. When no address is known (or the provider fails), the address is `Pinned location (lat, lng)`.',
    }),
    ApiOkResponse({ type: ReverseResponseDto }),
    ApiErrors({
      401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
      422: ['VALIDATION_ERROR'],
      429: ['RATE_LIMITED'],
    }),
  );
