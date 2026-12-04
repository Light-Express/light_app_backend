import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmailModule } from '../email/email.module';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { emailSendLimiter, loginLimiter } from './auth.rate-limits';
import { AuthService } from './auth.service';
import { OtpCode } from './entities/otp-code.entity';
import { Session } from './entities/session.entity';
import { OtpService } from './otp.service';
import { SessionService } from './session.service';
import { TokenModule } from './token.module';

const post = (path: string) => ({ path, method: RequestMethod.POST });

/** Owns /auth/*: register, email OTP, password and OTP login, reset, refresh, logout. */
@Module({
  imports: [
    TokenModule,
    TypeOrmModule.forFeature([OtpCode, Session]),
    UsersModule,
    EmailModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, OtpService, SessionService],
  exports: [AuthService, SessionService],
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(loginLimiter()).forRoutes(post('auth/login'));
    consumer
      .apply(emailSendLimiter())
      .forRoutes(
        post('auth/register'),
        post('auth/otp/resend'),
        post('auth/login/otp/request'),
        post('auth/password/forgot'),
      );
  }
}
