import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, Max, MaxLength, Min } from 'class-validator';

export class ValidatePromoDto {
  @ApiProperty({
    type: String,
    maxLength: 40,
    example: 'LIGHT10',
    description:
      'Trimmed and case-insensitive. An unknown code is `valid: false`, not an error.',
  })
  @IsString()
  @MaxLength(40)
  code: string;

  @ApiProperty({
    type: Number,
    minimum: 0,
    example: 2100,
    description: 'Naira, before discount (the quote subtotal)',
  })
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  subtotal: number;
}
