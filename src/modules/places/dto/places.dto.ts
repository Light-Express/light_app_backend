import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ToNumber } from '../../../common/dto/fields';

export class AutocompleteQueryDto {
  @ApiPropertyOptional({
    type: String,
    maxLength: 200,
    example: 'Ibom Plaza',
    description: 'Fewer than 2 characters returns no predictions',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @ApiPropertyOptional({
    type: String,
    maxLength: 200,
    description:
      'Sent by the app; ignored (MapTiler does not bill per session)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  sessionToken?: string;

  @ApiPropertyOptional({
    type: String,
    pattern: '^[A-Za-z]{2}$',
    default: 'ng',
    example: 'ng',
  })
  @IsOptional()
  @Matches(/^[A-Za-z]{2}$/, { message: 'Use a 2-letter country code' })
  country?: string;
}

export class ReverseQueryDto {
  @ApiProperty({
    type: Number,
    format: 'double',
    minimum: -90,
    maximum: 90,
    example: 5.0377,
  })
  @ToNumber()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  lat: number;

  @ApiProperty({
    type: Number,
    format: 'double',
    minimum: -180,
    maximum: 180,
    example: 7.9128,
  })
  @ToNumber()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  lng: number;
}

export class RoutePointDto {
  @ApiProperty({ type: Number, format: 'double', minimum: -90, maximum: 90 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  lat: number;

  @ApiProperty({ type: Number, format: 'double', minimum: -180, maximum: 180 })
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  lng: number;
}

export class RouteBodyDto {
  @ApiProperty({
    type: [RoutePointDto],
    minItems: 2,
    maxItems: 12,
    description: 'Pickup first, then the stops in delivery order',
  })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => RoutePointDto)
  points: RoutePointDto[];
}
