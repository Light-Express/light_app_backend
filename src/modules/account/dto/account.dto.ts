import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsString, Length, ValidateIf } from 'class-validator';
import {
  EmailField,
  FullNameField,
  NewPasswordField,
  OptionalNotNull,
  PasswordField,
  PhoneField,
} from '../../../common/dto/fields';
import { THEME_PREFS, type ThemePref } from '../../../domain';

export class UpdateMeDto {
  @OptionalNotNull()
  @FullNameField({ required: false })
  fullName?: string;

  @OptionalNotNull()
  @PhoneField({ required: false })
  phone?: string;

  @ApiPropertyOptional({ enum: THEME_PREFS })
  @OptionalNotNull()
  @IsIn(THEME_PREFS)
  themePref?: ThemePref;

  @OptionalNotNull()
  @EmailField({
    required: false,
    description:
      'Starts an email change: a code is sent to the new address. Confirm with POST /auth/verify-email (purpose CHANGE_EMAIL).',
  })
  newEmail?: string;

  @ValidateIf((dto: UpdateMeDto) => dto.newPassword !== undefined)
  @PasswordField({
    required: false,
    description: 'Required with `newPassword`',
  })
  currentPassword?: string;

  @OptionalNotNull()
  @NewPasswordField({
    required: false,
    description: 'Signs out your other devices',
  })
  newPassword?: string;

  @ApiPropertyOptional({
    type: Boolean,
    description: 'true cancels a scheduled account deletion',
  })
  @OptionalNotNull()
  @IsBoolean()
  cancelDeletion?: boolean;
}

export class DeleteMeDto {
  @ApiProperty({ type: String, minLength: 1, maxLength: 200, example: 'Other' })
  @IsString()
  @Length(1, 200)
  reason: string;

  @PasswordField()
  password: string;
}
