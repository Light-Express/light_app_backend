import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PAYMENT_STATUSES, type PaymentStatus } from '../../../domain';
import { OrderDto } from '../../orders/dto/order.response';
import type {
  SavedCardResponse,
  VerifyPaymentResponse,
} from '../payments.types';

export class SavedCardDto implements SavedCardResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, example: '4081' })
  last4: string;

  @ApiProperty({ type: String, example: 'Visa' })
  brand: string;

  @ApiProperty({ type: String, example: '12' })
  expMonth: string;

  @ApiProperty({ type: String, example: '2030' })
  expYear: string;
}

export class VerifyPaymentResultDto implements VerifyPaymentResponse {
  @ApiProperty({
    enum: PAYMENT_STATUSES,
    description: 'Only `SUCCESS` means paid',
  })
  status: PaymentStatus;

  @ApiPropertyOptional({
    type: OrderDto,
    description: 'For order payments: the order as it is now',
  })
  order?: OrderDto;
}
