import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  AppConfig,
  FeatureFlags,
  LatLng,
  OperatingHours,
  PromoBanner,
  ServiceArea,
  SupportContacts,
} from '../app-config.types';

/** OpenAPI schemas for GET /app/config. `implements` keeps them in step with the types. */
export class LatLngDto implements LatLng {
  @ApiProperty({ type: Number, format: 'double', example: 5.0377 })
  lat: number;

  @ApiProperty({ type: Number, format: 'double', example: 7.9128 })
  lng: number;
}

export class ServiceAreaDto implements ServiceArea {
  @ApiProperty({ type: String, example: 'Uyo' })
  name: string;

  @ApiProperty({ type: LatLngDto })
  center: LatLngDto;

  @ApiProperty({ type: Number, example: 15 })
  radiusKm: number;
}

export class FeatureFlagsDto implements FeatureFlags {
  @ApiProperty({ type: Boolean, example: false })
  payOnDelivery: boolean;

  @ApiProperty({ type: Boolean, example: true })
  promoBanner: boolean;

  @ApiProperty({
    type: Boolean,
    example: true,
    description: 'Light plans',
  })
  subscriptions: boolean;
}

export class PromoBannerDto implements PromoBanner {
  @ApiProperty({ type: String, example: 'Get 10% off your next delivery' })
  title: string;

  @ApiProperty({ type: String, example: 'Use code LIGHT10 at checkout' })
  subtitle: string;

  @ApiPropertyOptional({ type: String, example: 'LIGHT10' })
  code?: string;
}

export class OperatingHoursDto implements OperatingHours {
  @ApiProperty({
    type: String,
    pattern: String.raw`^\d{2}:\d{2}$`,
    example: '07:00',
    description: 'Africa/Lagos',
  })
  start: string;

  @ApiProperty({
    type: String,
    pattern: String.raw`^\d{2}:\d{2}$`,
    example: '21:00',
  })
  end: string;
}

export class SupportContactsDto implements SupportContacts {
  @ApiProperty({ type: String, example: '+2348000000000' })
  phone: string;

  @ApiProperty({ type: String, example: '+2348000000000' })
  whatsapp: string;

  @ApiProperty({
    type: String,
    format: 'email',
    example: 'support@lightexpress.ng',
  })
  email: string;
}

export class AppConfigDto implements AppConfig {
  @ApiProperty({
    type: String,
    example: '1.0.0',
    description: 'The app forces an update when it is older',
  })
  minAppVersion: string;

  @ApiProperty({ type: String, example: 'https://lightexpress.ng/download' })
  storeUrl: string;

  @ApiProperty({ type: FeatureFlagsDto })
  featureFlags: FeatureFlagsDto;

  @ApiPropertyOptional({
    type: PromoBannerDto,
    description: 'Only present when `featureFlags.promoBanner` is on',
  })
  promoBanner?: PromoBannerDto;

  @ApiProperty({ type: ServiceAreaDto })
  serviceArea: ServiceAreaDto;

  @ApiProperty({ type: OperatingHoursDto })
  operatingHours: OperatingHoursDto;

  @ApiProperty({ type: SupportContactsDto })
  support: SupportContactsDto;
}
