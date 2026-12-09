import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { OptionalAuth, Public } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { MessageResponseDto, OkResponseDto } from '../../common/dto/responses';
import type { RequestUser } from '../../common/request-user';
import { ApiErrors } from '../../common/swagger/api-error';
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
import { AuthSessionDto, RegisteredDto, TokensDto } from './dto/auth.response';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({
    summary: 'Create an account',
    description:
      'Emails a 6-digit verification code. Confirm with POST /auth/verify-email.',
  })
  @ApiCreatedResponse({ type: RegisteredDto })
  @ApiErrors({
    409: ['EMAIL_TAKEN'],
    422: ['VALIDATION_ERROR'],
    429: ['OTP_COOLDOWN', 'OTP_LOCKED', 'RATE_LIMITED'],
  })
  register(@Body() body: RegisterDto) {
    return this.auth.register(body);
  }

  @OptionalAuth()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Verify an email code and start a session',
    description:
      'Purpose `VERIFY` (default) after sign-up, or `CHANGE_EMAIL` (Bearer token required) to confirm a new address.',
  })
  @ApiOkResponse({ type: AuthSessionDto })
  @ApiErrors({
    400: ['OTP_INVALID', 'OTP_EXPIRED'],
    401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
    422: ['VALIDATION_ERROR'],
    429: ['OTP_LOCKED'],
  })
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
  @ApiOperation({
    summary: 'Send a new code',
    description:
      'One code per minute. `CHANGE_EMAIL` requires a Bearer token. Answers the same whether or not the account exists.',
  })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiErrors({
    401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
    422: ['VALIDATION_ERROR'],
    429: ['OTP_COOLDOWN', 'OTP_LOCKED', 'RATE_LIMITED'],
  })
  resendOtp(@Body() body: ResendOtpDto, @CurrentUser() user?: RequestUser) {
    return this.auth.resendOtp(body.email, body.purpose, user);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Log in with email and password',
    description:
      'An unverified account gets `EMAIL_NOT_VERIFIED` and a new code is emailed.',
  })
  @ApiOkResponse({ type: AuthSessionDto })
  @ApiErrors({
    401: ['INVALID_CREDENTIALS'],
    403: ['EMAIL_NOT_VERIFIED'],
    422: ['VALIDATION_ERROR'],
    429: ['RATE_LIMITED'],
  })
  login(@Body() body: LoginDto, @Headers('user-agent') device?: string) {
    return this.auth.login(body, device);
  }

  @Public()
  @Post('login/otp/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Email a login code',
    description: 'Answers the same whether or not the account exists.',
  })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiErrors({ 422: ['VALIDATION_ERROR'], 429: ['RATE_LIMITED'] })
  requestLoginOtp(@Body() body: EmailDto) {
    return this.auth.requestLoginOtp(body.email);
  }

  @Public()
  @Post('login/otp/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Log in with an emailed code',
    description: 'Codes last 10 minutes; 5 wrong tries lock for 15 minutes.',
  })
  @ApiOkResponse({ type: AuthSessionDto })
  @ApiErrors({
    400: ['OTP_INVALID', 'OTP_EXPIRED'],
    422: ['VALIDATION_ERROR'],
    429: ['OTP_LOCKED'],
  })
  verifyLoginOtp(
    @Body() body: EmailCodeDto,
    @Headers('user-agent') device?: string,
  ) {
    return this.auth.verifyLoginOtp(body.email, body.code, device);
  }

  @Public()
  @Post('password/forgot')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Email a password reset code',
    description: 'Answers the same whether or not the account exists.',
  })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiErrors({ 422: ['VALIDATION_ERROR'], 429: ['RATE_LIMITED'] })
  forgotPassword(@Body() body: EmailDto) {
    return this.auth.forgotPassword(body.email);
  }

  @Public()
  @Post('password/reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Set a new password with a reset code',
    description: 'Signs out every device.',
  })
  @ApiOkResponse({ type: OkResponseDto })
  @ApiErrors({
    400: ['OTP_INVALID', 'OTP_EXPIRED'],
    422: ['VALIDATION_ERROR'],
    429: ['OTP_LOCKED'],
  })
  resetPassword(@Body() body: ResetPasswordDto) {
    return this.auth.resetPassword(body);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Exchange a refresh token for new tokens',
    description:
      'The refresh token rotates. Reusing an old one (after a 30 s grace) ends the session.',
  })
  @ApiOkResponse({ type: TokensDto })
  @ApiErrors({ 401: ['INVALID_REFRESH'], 422: ['VALIDATION_ERROR'] })
  refresh(@Body() body: RefreshDto) {
    return this.auth.refresh(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Log out this device or all devices' })
  @ApiNoContentResponse({ description: 'Logged out' })
  @ApiErrors({
    401: ['UNAUTHORIZED', 'TOKEN_EXPIRED'],
    422: ['VALIDATION_ERROR'],
  })
  logout(@Body() body: LogoutDto, @CurrentUser() user: RequestUser) {
    return this.auth.logout(user, body.scope);
  }
}
