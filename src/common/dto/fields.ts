import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Same rules as the app's `shared/utils/validation.ts`. */
export const EmailField = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim().toLowerCase() : value,
    ),
    IsEmail({}, { message: 'Enter a valid email address' }),
    MaxLength(254),
  );

export const PhoneField = () =>
  applyDecorators(
    Matches(/^\+234[789][01]\d{8}$/, {
      message: 'Enter a valid Nigerian mobile number',
    }),
  );

export const FullNameField = () =>
  applyDecorators(
    Transform(trim),
    IsString(),
    Length(2, 120, { message: 'Enter your full name' }),
  );

/** For passwords being set. bcrypt only reads the first 72 bytes. */
export const NewPasswordField = () =>
  applyDecorators(
    IsString(),
    Length(8, 72, { message: 'Use 8 to 72 characters' }),
    Matches(/[A-Za-z]/, { message: 'Add at least one letter' }),
    Matches(/\d/, { message: 'Add at least one number' }),
  );

/** For passwords being checked: no composition rules. */
export const PasswordField = () => applyDecorators(IsString(), Length(1, 128));

export const OtpField = () =>
  applyDecorators(Matches(/^\d{6}$/, { message: 'Enter the 6-digit code' }));
