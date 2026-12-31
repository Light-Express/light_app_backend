import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { RiderFix } from '../../../common/ports/rider-directory.port';
import {
  DELIVERY_TYPES,
  type DeliveryType,
  RIDER_STATUSES,
  type RiderStatus,
} from '../../../domain';
import type {
  LocationResponse,
  OfferPickup,
  OfferResponse,
  RiderAccountResponse,
  RiderStatusResponse,
} from '../riders.types';

class RiderFixDto implements RiderFix {
  @ApiProperty({ type: Number })
  lat: number;

  @ApiProperty({ type: Number })
  lng: number;

  @ApiPropertyOptional({ type: Number })
  heading?: number;

  @ApiProperty({ type: String, format: 'date-time' })
  at: string;
}

export class RiderAccountDto implements RiderAccountResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, format: 'uuid' })
  userId: string;

  @ApiProperty({ type: String, example: 'Emeka Johnson' })
  name: string;

  @ApiProperty({ type: String, example: '+2348012345678' })
  phone: string;

  @ApiProperty({ type: String, nullable: true })
  photoUrl: string | null;

  @ApiProperty({ type: String, example: 'Honda CG125' })
  vehicle: string;

  @ApiProperty({ type: String, example: 'AKS-123-XY' })
  plateNumber: string;

  @ApiProperty({ type: Number, example: 4.8 })
  rating: number;

  @ApiProperty({ type: Number })
  ratingCount: number;

  @ApiProperty({ enum: RIDER_STATUSES })
  status: RiderStatus;

  @ApiProperty({ type: RiderFixDto, nullable: true })
  location: RiderFixDto | null;
}

export class RiderAccountPageDto {
  @ApiProperty({ type: [RiderAccountDto] })
  items: RiderAccountDto[];

  @ApiProperty({ type: Number, example: 1 })
  page: number;

  @ApiProperty({ type: Boolean })
  hasMore: boolean;
}

export class RiderStatusDto implements RiderStatusResponse {
  @ApiProperty({ enum: RIDER_STATUSES })
  status: RiderStatus;
}

class OfferPickupDto implements OfferPickup {
  @ApiProperty({ type: String })
  address: string;

  @ApiProperty({ type: Number })
  lat: number;

  @ApiProperty({ type: Number })
  lng: number;
}

export class OfferDto implements OfferResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, format: 'uuid' })
  orderId: string;

  @ApiProperty({ type: String, example: 'LX-10293' })
  code: string;

  @ApiProperty({ enum: DELIVERY_TYPES })
  deliveryType: DeliveryType;

  @ApiProperty({ type: OfferPickupDto })
  pickup: OfferPickupDto;

  @ApiProperty({ type: Number, example: 2 })
  drops: number;

  @ApiProperty({ type: Number, nullable: true, example: 1.4 })
  distanceKm: number | null;

  @ApiProperty({ type: String, format: 'date-time' })
  expiresAt: string;
}

export class LocationResultDto implements LocationResponse {
  @ApiPropertyOptional({ type: Number, description: 'To the next stop' })
  etaMinutes?: number;
}
