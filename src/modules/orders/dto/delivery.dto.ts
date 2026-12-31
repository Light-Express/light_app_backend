import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';
import {
  ApiField,
  OptionalNotNull,
  OtpField,
  PhoneField,
  ToNumber,
  Trim,
} from '../../../common/dto/fields';
import { PageQueryDto } from '../../../common/pagination/page';
import { ORDER_STATUSES, type OrderStatus } from '../../../domain';
import {
  ContactNameField,
  Nested,
  OptionalText,
  QuotePlaceDto,
} from './order.dto';

// ───────────────────────────── Rider ─────────────────────────────

/** The `payload` part of POST /rider/orders/:id/stops/:stopId/deliver (with a `podPhoto` file). */
export class DeliverDropDto {
  @OtpField({ description: 'The code the recipient reads out' })
  otp: string;

  @OptionalText(80, {
    example: 'Chidi Okon',
    description: 'Defaults to the drop contact',
  })
  receivedBy?: string;
}

export class FailDropDto {
  @ApiField({
    type: String,
    minLength: 3,
    maxLength: 300,
    example: 'Recipient not reachable',
  })
  @Trim()
  @IsString()
  @Length(3, 300, { message: 'Say why in 3 to 300 characters' })
  reason: string;
}

// ───────────────────────────── Admin ─────────────────────────────

export class AdminOrdersQueryDto extends PageQueryDto {
  @ApiField({ enum: ORDER_STATUSES, required: false })
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: OrderStatus;
}

export class SupportCancelDto {
  @ApiField({
    type: String,
    minLength: 3,
    maxLength: 300,
    example: 'Customer called to cancel',
  })
  @Trim()
  @IsString()
  @Length(3, 300)
  reason: string;

  @ApiField({
    type: Number,
    minimum: 0,
    required: false,
    description: 'Naira kept; default 0. At most the order total.',
  })
  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(0)
  fee?: number;
}

/** Send only what changes. A new place needs its address and coordinates together. */
export class EditDropDto {
  @Nested(() => QuotePlaceDto, { required: false })
  @IsOptional()
  @Type(() => QuotePlaceDto)
  place?: QuotePlaceDto;

  @OptionalNotNull()
  @ContactNameField()
  contactName?: string;

  @OptionalNotNull()
  @PhoneField()
  contactPhone?: string;

  @OptionalText(200, { description: 'For the rider' })
  notes?: string;
}
