import { applyDecorators } from '@nestjs/common';
import {
  IsDefined,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  ApiField,
  type FieldDocs,
  OptionalNotNull,
  Trim,
} from '../../../common/dto/fields';
import { ADDRESS_LABELS, type AddressLabel } from '../../../domain';

/** Same limits as the spec (the app's own limits are tighter: 24 and 140 characters). */
const CUSTOM_LABEL_MAX = 40;
const NOTES_MAX = 200;
const PLACE_ID_MAX = 512;

const LabelField = (docs?: FieldDocs) =>
  applyDecorators(
    ApiField({ enum: ADDRESS_LABELS, example: 'Home' }, docs),
    IsIn(ADDRESS_LABELS),
  );

const AddressTextField = (docs?: FieldDocs) =>
  applyDecorators(
    ApiField(
      {
        type: String,
        minLength: 3,
        maxLength: 300,
        example: 'Ibom Plaza, Uyo',
      },
      docs,
    ),
    Trim(),
    IsString(),
    Length(3, 300, { message: 'Enter an address of 3 to 300 characters' }),
  );

const CoordinateField = (limit: 90 | 180, example: number, docs?: FieldDocs) =>
  applyDecorators(
    ApiField(
      {
        type: Number,
        format: 'double',
        minimum: -limit,
        maximum: limit,
        example,
      },
      docs,
    ),
    IsNumber({ allowNaN: false, allowInfinity: false }),
    Min(-limit),
    Max(limit),
  );

/** Optional text that `null` (or an empty string) clears. */
const ClearableTextField = (maxLength: number, docs: FieldDocs) =>
  applyDecorators(
    ApiField(
      { type: String, maxLength, nullable: true, required: false },
      docs,
    ),
    IsOptional(),
    Trim(),
    IsString(),
    MaxLength(maxLength),
  );

const CustomLabelField = () =>
  ClearableTextField(CUSTOM_LABEL_MAX, {
    example: "Mum's house",
    description: 'Kept only when `label` is `Other`',
  });

const NotesField = () =>
  ClearableTextField(NOTES_MAX, {
    example: '2nd floor, Suite 4',
    description: 'For the rider: gate colour, floor, landmark',
  });

const PlaceIdField = () =>
  ClearableTextField(PLACE_ID_MAX, { example: 'p_ibom_plaza' });

/** The app's `AddressInput`. */
export class CreateAddressDto {
  @LabelField()
  label: AddressLabel;

  @CustomLabelField()
  customLabel?: string | null;

  @NotesField()
  notes?: string | null;

  @AddressTextField()
  address: string;

  @CoordinateField(90, 5.0377)
  lat: number;

  @CoordinateField(180, 7.9128)
  lng: number;

  @PlaceIdField()
  placeId?: string | null;
}

/** A new location is sent whole: `address`, `lat` and `lng` together. */
const PartOfLocation = () =>
  applyDecorators(
    ValidateIf(
      (dto: UpdateAddressDto) =>
        dto.address !== undefined ||
        dto.lat !== undefined ||
        dto.lng !== undefined,
    ),
    IsDefined({ message: 'Send address, lat and lng together' }),
  );

/**
 * Partial `AddressInput`. Absent fields are left as they are; `null` clears `customLabel`,
 * `notes` and `placeId`.
 */
export class UpdateAddressDto {
  @OptionalNotNull()
  @LabelField({ required: false })
  label?: AddressLabel;

  @CustomLabelField()
  customLabel?: string | null;

  @NotesField()
  notes?: string | null;

  @PartOfLocation()
  @AddressTextField({ required: false })
  address?: string;

  @PartOfLocation()
  @CoordinateField(90, 5.0377, { required: false })
  lat?: number;

  @PartOfLocation()
  @CoordinateField(180, 7.9128, { required: false })
  lng?: number;

  @PlaceIdField()
  placeId?: string | null;
}
