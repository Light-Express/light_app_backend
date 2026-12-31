import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DELIVERY_TYPES,
  type DeliveryType,
  PLAN_CODES,
  type PlanCode,
} from '../../../domain';
import type {
  AppliedPlan,
  DeliveryPricing,
  PricingConfig,
} from '../pricing.types';

/** OpenAPI schemas for GET /pricing/config. `implements` keeps them in step with the types. */
export class DeliveryPricingDto implements DeliveryPricing {
  @ApiProperty({ enum: DELIVERY_TYPES, example: 'STANDARD' })
  deliveryType: DeliveryType;

  @ApiProperty({
    type: Number,
    example: 1500,
    description: 'Naira, charged once for the nearest drop',
  })
  firstDropPrice: number;

  @ApiProperty({
    type: Number,
    example: 300,
    description: 'Naira, for every drop after the first',
  })
  additionalDropIncrement: number;

  @ApiProperty({ type: String, nullable: true, example: 'Within 3 hours' })
  etaPromise: string | null;
}

export class AppliedPlanDto implements AppliedPlan {
  @ApiProperty({ enum: PLAN_CODES, example: 'BASIC' })
  code: PlanCode;

  @ApiProperty({ type: String, example: 'Basic Light' })
  name: string;
}

export class PricingConfigDto implements PricingConfig {
  @ApiProperty({ type: String, enum: ['NGN'], example: 'NGN' })
  currency: 'NGN';

  @ApiPropertyOptional({
    type: AppliedPlanDto,
    description:
      'Present for subscribers: `standard` already holds their plan rates',
  })
  appliedPlan?: AppliedPlanDto;

  @ApiProperty({ type: Number, example: 10 })
  maxDrops: number;

  @ApiProperty({ type: Number, example: 300, description: 'Naira' })
  cancellationFee: number;

  @ApiProperty({ type: DeliveryPricingDto })
  standard: DeliveryPricingDto;

  @ApiProperty({ type: DeliveryPricingDto })
  express: DeliveryPricingDto;
}
