import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class VerifyPaymentDto {
  @ApiProperty({
    type: String,
    example: 'LX-ORD-3f9a1c0b7d2e4a61',
    description: 'The `reference` from the checkout',
  })
  @IsString()
  @Length(1, 100)
  reference: string;
}
