import { IsBoolean, IsIn, IsString, Length, ValidateIf } from 'class-validator';
import {
  EmailField,
  FullNameField,
  NewPasswordField,
  PasswordField,
  PhoneField,
} from '../../../common/dto/fields';
import { THEME_PREFS, type ThemePref } from '../../../domain';

/** Skips a field that is absent, but still rejects `null`. */
const Optional = () => ValidateIf((_, value) => value !== undefined);

export class UpdateMeDto {
  @Optional()
  @FullNameField()
  fullName?: string;

  @Optional()
  @PhoneField()
  phone?: string;

  @Optional()
  @IsIn(THEME_PREFS)
  themePref?: ThemePref;

  @Optional()
  @EmailField()
  newEmail?: string;

  @ValidateIf((dto: UpdateMeDto) => dto.newPassword !== undefined)
  @PasswordField()
  currentPassword?: string;

  @Optional()
  @NewPasswordField()
  newPassword?: string;

  @Optional()
  @IsBoolean()
  cancelDeletion?: boolean;
}

export class DeleteMeDto {
  @IsString()
  @Length(1, 200)
  reason: string;

  @PasswordField()
  password: string;
}
