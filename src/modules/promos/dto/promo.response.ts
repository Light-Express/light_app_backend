import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { PromoValidationResponse } from '../promos.types';

/** OpenAPI schema for POST /promos/validate. `implements` keeps it in step with the type. */
export class PromoValidationDto implements PromoValidationResponse {
  @ApiProperty({ type: Boolean, example: true })
  valid: boolean;

  @ApiPropertyOptional({
    type: String,
    example: 'Spend at least ₦2,000 to use this code.',
    description: 'Only when `valid` is false; show it as-is',
  })
  reason?: string;

  @ApiPropertyOptional({
    type: String,
    example: '10% off',
    description: 'Only when `valid` is true',
  })
  description?: string;
}
