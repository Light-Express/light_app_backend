import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import {
  EmailField,
  FullNameField,
  NewPasswordField,
  OtpField,
  PasswordField,
  PhoneField,
} from '../../../common/dto/fields';
import { OTP_PURPOSES, type OtpPurpose } from '../../../domain';

export class EmailDto {
  @EmailField()
  email: string;
}

export class RegisterDto extends EmailDto {
  @FullNameField()
  fullName: string;

  @PhoneField()
  phone: string;

  @NewPasswordField()
  password: string;
}

export class EmailCodeDto extends EmailDto {
  @OtpField()
  code: string;
}

export class VerifyEmailDto extends EmailCodeDto {
  @IsOptional()
  @IsIn(['VERIFY', 'CHANGE_EMAIL'])
  purpose?: 'VERIFY' | 'CHANGE_EMAIL';
}

export class ResendOtpDto extends EmailDto {
  @IsIn(OTP_PURPOSES)
  purpose: OtpPurpose;
}

export class LoginDto extends EmailDto {
  @PasswordField()
  password: string;
}

export class ResetPasswordDto extends EmailCodeDto {
  @NewPasswordField()
  newPassword: string;
}

export class RefreshDto {
  @IsString()
  @MaxLength(200)
  refreshToken: string;
}

export class LogoutDto {
  @IsIn(['DEVICE', 'ALL'])
  scope: 'DEVICE' | 'ALL';

  /** Sent by the app. The session is identified by the access token instead. */
  @IsOptional()
  @IsString()
  refreshToken?: string | null;
}
