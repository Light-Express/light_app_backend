import { applyDecorators } from '@nestjs/common';
import { ApiProperty, type ApiPropertyOptions } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNumber,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

/**
 * Field decorators: validation plus the OpenAPI schema. Every property states its `type`
 * explicitly. Without it, Swagger UI falls back to `string` and sends numbers and booleans as
 * strings (`"5"` instead of `5`), which then fail validation here.
 * Pass `{ required: false }` for optional fields.
 */
export type FieldDocs = ApiPropertyOptions;

/** `@ApiProperty` with a field's defaults, overridable per use (e.g. `{ required: false }`). */
export const ApiField = (base: FieldDocs, extra?: FieldDocs) =>
  ApiProperty({ ...base, ...extra } as ApiPropertyOptions);

const PHONE = /^\+234[789][01]\d{8}$/;
const OTP = /^\d{6}$/;

/** Trims strings; anything else is left for validation to reject. */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

/** Same rules as the app's `shared/utils/validation.ts`. */
export const EmailField = (docs?: FieldDocs) =>
  applyDecorators(
    ApiField(
      {
        type: String,
        format: 'email',
        maxLength: 254,
        example: 'ada@example.com',
      },
      docs,
    ),
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim().toLowerCase() : value,
    ),
    IsEmail({}, { message: 'Enter a valid email address' }),
    MaxLength(254),
  );

export const PhoneField = (docs?: FieldDocs) =>
  applyDecorators(
    ApiField(
      {
        type: String,
        pattern: PHONE.source,
        example: '+2348012345678',
        description: 'Nigerian mobile number in +234 format',
      },
      docs,
    ),
    Matches(PHONE, {
      message: 'Enter a valid Nigerian mobile number',
    }),
  );

export const FullNameField = (docs?: FieldDocs) =>
  applyDecorators(
    ApiField(
      { type: String, minLength: 2, maxLength: 120, example: 'Ada Obi' },
      docs,
    ),
    Trim(),
    IsString(),
    Length(2, 120, { message: 'Enter your full name' }),
  );

/** For passwords being set. bcrypt only reads the first 72 bytes. */
export const NewPasswordField = (docs?: FieldDocs) =>
  applyDecorators(
    ApiField(
      {
        type: String,
        format: 'password',
        minLength: 8,
        maxLength: 72,
        example: 'Password1',
        description: '8–72 characters with at least one letter and one number',
      },
      docs,
    ),
    IsString(),
    Length(8, 72, { message: 'Use 8 to 72 characters' }),
    Matches(/[A-Za-z]/, { message: 'Add at least one letter' }),
    Matches(/\d/, { message: 'Add at least one number' }),
  );

/** For passwords being checked: no composition rules. */
export const PasswordField = (docs?: FieldDocs) =>
  applyDecorators(
    ApiField(
      {
        type: String,
        format: 'password',
        minLength: 1,
        maxLength: 128,
        example: 'Password1',
      },
      docs,
    ),
    IsString(),
    Length(1, 128),
  );

/** Sent as a string so leading zeros survive ("012345"). */
export const OtpField = (docs?: FieldDocs) =>
  applyDecorators(
    ApiField(
      {
        type: String,
        pattern: OTP.source,
        example: '123456',
        description: '6-digit code, as a string',
      },
      docs,
    ),
    Matches(OTP, { message: 'Enter the 6-digit code' }),
  );

/** A street address as text (saved addresses, order stops). */
export const AddressTextField = (docs?: FieldDocs) =>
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

/** Latitude (`limit` 90) or longitude (`limit` 180) in degrees. */
export const CoordinateField = (
  limit: 90 | 180,
  example: number,
  docs?: FieldDocs,
) =>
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

/** For PATCH fields: skips a field that is absent, but still rejects `null`. */
export const OptionalNotNull = () =>
  ValidateIf((_, value) => value !== undefined);

/**
 * Query and path parameters always arrive as strings, from every client (Postman included).
 * Put this before `@IsNumber()`/`@IsInt()` on query DTO fields to convert "5" → 5.
 * Anything that is not a finite number is left as-is, so validation rejects it with a 422.
 */
export const ToNumber = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string' || value.trim() === '') return value;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : value;
  });

/** "true"/"false" in a query string → boolean. Anything else is left for validation to reject. */
export const ToBoolean = () =>
  Transform(({ value }: { value: unknown }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  });
