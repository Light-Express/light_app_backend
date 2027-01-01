import { ApiProperty } from '@nestjs/swagger';
import type { Place, PlacePrediction } from '../places.types';

/** OpenAPI schemas for /places. `implements` keeps them in step with the types. */
export class PlacePredictionDto implements PlacePrediction {
  @ApiProperty({ type: String, example: 'p_ibom_plaza' })
  placeId: string;

  @ApiProperty({ type: String, example: 'Ibom Plaza' })
  primary: string;

  @ApiProperty({ type: String, example: 'Uyo' })
  secondary: string;

  @ApiProperty({ type: String, example: 'Ibom Plaza, Uyo' })
  address: string;

  @ApiProperty({ type: Number, format: 'double', example: 5.0377 })
  lat: number;

  @ApiProperty({ type: Number, format: 'double', example: 7.9128 })
  lng: number;
}

export class AutocompleteResponseDto {
  @ApiProperty({ type: PlacePredictionDto, isArray: true })
  predictions: PlacePredictionDto[];
}

export class LandmarksResponseDto {
  @ApiProperty({ type: PlacePredictionDto, isArray: true })
  landmarks: PlacePredictionDto[];
}

export class PlaceDto implements Place {
  @ApiProperty({ type: String, example: 'Ibom Plaza, Uyo' })
  address: string;

  @ApiProperty({ type: Number, format: 'double', example: 5.0377 })
  lat: number;

  @ApiProperty({ type: Number, format: 'double', example: 7.9128 })
  lng: number;
}

export class ReverseResponseDto {
  @ApiProperty({ type: PlaceDto })
  place: PlaceDto;
}

export class RouteResponseDto {
  @ApiProperty({ type: Number, example: 4.2, description: 'Total driving km' })
  distanceKm: number;

  @ApiProperty({ type: Number, isArray: true, example: [2.1, 2.1] })
  legsKm: number[];

  @ApiProperty({
    type: 'array',
    items: {
      type: 'object',
      properties: { lat: { type: 'number' }, lng: { type: 'number' } },
    },
    description: 'Points to draw along the roads',
  })
  geometry: Array<{ lat: number; lng: number }>;

  @ApiProperty({ enum: ['road', 'estimate'], example: 'road' })
  source: 'road' | 'estimate';
}
