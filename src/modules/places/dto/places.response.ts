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
