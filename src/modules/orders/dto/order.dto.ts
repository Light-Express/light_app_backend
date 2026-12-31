import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  AddressTextField,
  ApiField,
  CoordinateField,
  type FieldDocs,
  PhoneField,
  Trim,
} from '../../../common/dto/fields';
import { PageQueryDto } from '../../../common/pagination/page';
import {
  DELIVERY_TYPES,
  type DeliveryType,
  PACKAGE_CATEGORIES,
  PACKAGE_SIZES,
  type PackageCategory,
  type PackageSize,
  PAYMENT_METHOD_TYPES,
  type PaymentMethodType,
} from '../../../domain';
import { ORDER_TABS, type OrdersTab } from '../orders.types';

/** Matches the CHECK on `pricing_settings.max_drops`; the live limit comes from pricing. */
const DROPS_HARD_LIMIT = 50;

const DeliveryTypeField = (docs?: FieldDocs) =>
  applyDecorators(
    ApiField({ enum: DELIVERY_TYPES, example: 'STANDARD' }, docs),
    IsIn(DELIVERY_TYPES),
  );

const ClientIdField = () =>
  applyDecorators(
    ApiField({
      type: String,
      maxLength: 64,
      example: 'd1',
      description: "The app's id for the drop; the quote refers to drops by it",
    }),
    IsString(),
    Length(1, 64),
  );

export const ContactNameField = () =>
  applyDecorators(
    ApiField({ type: String, minLength: 2, maxLength: 80, example: 'Ada Obi' }),
    Trim(),
    IsString(),
    Length(2, 80, { message: 'Enter a name of 2 to 80 characters' }),
  );

export const OptionalText = (maxLength: number, docs: FieldDocs) =>
  applyDecorators(
    ApiField({ type: String, maxLength, required: false }, docs),
    IsOptional(),
    Trim(),
    IsString(),
    MaxLength(maxLength),
  );

export const Nested = <T>(type: () => new () => T, docs?: FieldDocs) =>
  applyDecorators(ApiField({ type }, docs), ValidateNested(), Type(type));

const NestedList = <T>(
  type: () => new () => T,
  docs: FieldDocs,
  ...rules: PropertyDecorator[]
) =>
  applyDecorators(
    ApiField({ type: [type()] } as FieldDocs, docs),
    IsArray(),
    ...rules,
    ValidateNested({ each: true }),
    Type(type),
  );

const PromoCodeField = (description: string) =>
  OptionalText(40, { example: 'LIGHT10', description });

// ───────────────────────────── Quote ─────────────────────────────

export class QuotePlaceDto {
  @CoordinateField(90, 5.0377)
  lat: number;

  @CoordinateField(180, 7.9128)
  lng: number;

  @AddressTextField()
  address: string;
}

export class QuoteDropDto extends QuotePlaceDto {
  @ClientIdField()
  clientId: string;
}

/** The app's `QuoteRequest`. */
export class QuoteRequestDto {
  @DeliveryTypeField()
  deliveryType: DeliveryType;

  @Nested(() => QuotePlaceDto)
  pickup: QuotePlaceDto;

  // An empty list or more than `maxDrops` get their own error codes from the service.
  @NestedList(
    () => QuoteDropDto,
    { description: '1 to `maxDrops` drops, in the order the user added them' },
    ArrayMaxSize(DROPS_HARD_LIMIT),
    ArrayUnique((drop: QuoteDropDto) => drop.clientId, {
      message: 'Each drop needs its own clientId',
    }),
  )
  dropoffs: QuoteDropDto[];

  @PromoCodeField(
    'Checked like /promos/validate; a code that does not apply gives no discount',
  )
  promoCode?: string;
}

// ───────────────────────────── Create ─────────────────────────────

export class OrderPickupDto extends QuotePlaceDto {
  @ContactNameField()
  contactName: string;

  @PhoneField()
  contactPhone: string;

  /** The app sends the place it picked whole; the id is not needed. */
  @OptionalText(512, { description: 'Ignored' })
  placeId?: string;
}

export class OrderDropDto extends QuotePlaceDto {
  @ClientIdField()
  clientId: string;

  @ContactNameField()
  contactName: string;

  @PhoneField()
  contactPhone: string;

  @OptionalText(200, {
    example: 'Blue gate, 2nd floor',
    description: 'For the rider',
  })
  notes?: string;
}

export class PackageDto {
  @ApiField({ enum: PACKAGE_CATEGORIES, example: 'Documents' })
  @IsIn(PACKAGE_CATEGORIES)
  category: PackageCategory;

  @ApiField({ enum: PACKAGE_SIZES, example: 'SMALL' })
  @IsIn(PACKAGE_SIZES)
  size: PackageSize;

  @ApiField({ type: String, maxLength: 200, example: 'Signed contract' })
  @Trim()
  @IsString()
  @MaxLength(200)
  description: string;

  @ApiField({ type: Boolean, example: false })
  @IsBoolean()
  fragile: boolean;

  @ApiField({
    type: Number,
    minimum: 0,
    required: false,
    example: 15000,
    description: 'Naira',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  declaredValue?: number;
}

/** The app's `PaymentChoice`. */
export class PaymentChoiceDto {
  @ApiField({
    enum: PAYMENT_METHOD_TYPES,
    example: 'PAYSTACK',
    description:
      '`CREDIT` uses Light Credit first and any remainder goes to Paystack',
  })
  @IsIn(PAYMENT_METHOD_TYPES)
  type: PaymentMethodType;

  @ApiField({
    type: Boolean,
    required: false,
    description:
      '`PAYSTACK` only: keep the card for next time. Ignored while saved cards are switched off (`SAVE_CARDS_ENABLED`).',
  })
  @IsOptional()
  @IsBoolean()
  saveCard?: boolean;

  @ApiField({
    type: String,
    required: false,
    description: 'Required for `SAVED_CARD`',
  })
  @ValidateIf((choice: PaymentChoiceDto) => choice.type === 'SAVED_CARD')
  @IsString()
  @Length(1, 64)
  cardId?: string;
}

/**
 * The app's `CreateOrderInput`. JSON, or multipart with this object in a `payload` part and an
 * optional `packagePhoto` file. Prices always come from the quote.
 */
export class CreateOrderDto {
  @ApiField({ type: String, format: 'uuid' })
  @IsUUID()
  quoteId: string;

  /** The quote decides; accepted because the app sends it. */
  @DeliveryTypeField({
    required: false,
    description: 'Ignored: the quote decides',
  })
  @IsOptional()
  deliveryType?: DeliveryType;

  @Nested(() => OrderPickupDto)
  pickup: OrderPickupDto;

  @NestedList(
    () => OrderDropDto,
    { description: "Exactly the quote's drops (same clientIds)" },
    ArrayMinSize(1),
    ArrayMaxSize(DROPS_HARD_LIMIT),
    ArrayUnique((drop: OrderDropDto) => drop.clientId, {
      message: 'Each drop needs its own clientId',
    }),
  )
  dropoffs: OrderDropDto[];

  @Nested(() => PackageDto)
  package: PackageDto;

  @ApiField({
    type: String,
    format: 'date-time',
    nullable: true,
    required: false,
    description: 'Omit or `null` to deliver now',
  })
  @IsOptional()
  @IsISO8601({ strict: true })
  scheduledFor?: string | null;

  @PromoCodeField('Ignored: the quote already carries it')
  promoCode?: string;

  @Nested(() => PaymentChoiceDto)
  payment: PaymentChoiceDto;
}

// ───────────────────────────── List and actions ─────────────────────────────

export class ListOrdersQueryDto extends PageQueryDto {
  @ApiField({
    enum: ORDER_TABS,
    required: false,
    default: 'active',
  })
  @IsOptional()
  @IsIn(ORDER_TABS)
  tab: OrdersTab = 'active';
}

export class CancelOrderDto {
  @OptionalText(300, { example: 'Changed my mind' })
  reason?: string;
}

export class RateOrderDto {
  @ApiField({ type: Number, minimum: 1, maximum: 5, example: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  stars: number;

  @ApiField({
    type: [String],
    required: false,
    maxItems: 5,
    example: ['On time', 'Polite'],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @Length(1, 40, { each: true })
  tags?: string[];

  @OptionalText(500, { example: 'Very careful with the package' })
  comment?: string;
}

export class AppFeedbackDto {
  @ApiField({ type: String, minLength: 1, maxLength: 1000 })
  @Trim()
  @IsString()
  @Length(1, 1000, { message: 'Write 1 to 1000 characters' })
  message: string;
}
