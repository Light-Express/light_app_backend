import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { OptionalAuth, Public } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { RequestUser } from '../../common/request-user';
import { AuthService } from './auth.service';
import {
  EmailCodeDto,
  EmailDto,
  LoginDto,
  LogoutDto,
  RefreshDto,
  RegisterDto,
  ResendOtpDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './dto/auth.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  register(@Body() body: RegisterDto) {
    return this.auth.register(body);
  }

  @OptionalAuth()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  verifyEmail(
    @Body() body: VerifyEmailDto,
    @CurrentUser() user?: RequestUser,
    @Headers('user-agent') device?: string,
  ) {
    return this.auth.verifyEmail(body, user, device);
  }

  @OptionalAuth()
  @Post('otp/resend')
  @HttpCode(HttpStatus.OK)
  resendOtp(@Body() body: ResendOtpDto, @CurrentUser() user?: RequestUser) {
    return this.auth.resendOtp(body.email, body.purpose, user);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() body: LoginDto, @Headers('user-agent') device?: string) {
    return this.auth.login(body, device);
  }

  @Public()
  @Post('login/otp/request')
  @HttpCode(HttpStatus.OK)
  requestLoginOtp(@Body() body: EmailDto) {
    return this.auth.requestLoginOtp(body.email);
  }

  @Public()
  @Post('login/otp/verify')
  @HttpCode(HttpStatus.OK)
  verifyLoginOtp(
    @Body() body: EmailCodeDto,
    @Headers('user-agent') device?: string,
  ) {
    return this.auth.verifyLoginOtp(body.email, body.code, device);
  }

  @Public()
  @Post('password/forgot')
  @HttpCode(HttpStatus.OK)
  forgotPassword(@Body() body: EmailDto) {
    return this.auth.forgotPassword(body.email);
  }

  @Public()
  @Post('password/reset')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() body: ResetPasswordDto) {
    return this.auth.resetPassword(body);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() body: RefreshDto) {
    return this.auth.refresh(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  logout(@Body() body: LogoutDto, @CurrentUser() user: RequestUser) {
    return this.auth.logout(user, body.scope);
  }
}
