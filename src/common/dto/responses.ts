import { ApiProperty } from '@nestjs/swagger';

/** `{ message }`, e.g. "If an account exists, we sent a code". */
export class MessageResponseDto {
  @ApiProperty({
    type: String,
    example: 'If an account exists, we sent a code',
  })
  message: string;
}

/** `{ ok: true }` */
export class OkResponseDto {
  @ApiProperty({ type: Boolean, enum: [true], example: true })
  ok: true;
}
