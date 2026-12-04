import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  IS_OPTIONAL_AUTH_KEY,
  IS_PUBLIC_KEY,
} from '../../../common/decorators/auth.decorators';
import { AppException } from '../../../common/errors/app.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import type { AuthenticatedRequest } from '../../../common/request-user';
import { TokenService } from '../token.service';

/** Global: every route needs `Authorization: Bearer <token>` unless marked otherwise. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly tokens: TokenService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.has(IS_PUBLIC_KEY, context)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    if (!header && this.has(IS_OPTIONAL_AUTH_KEY, context)) return true;

    const [scheme, token] = header?.split(' ') ?? [];
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw this.unauthorized(ErrorCode.UNAUTHORIZED, 'Please sign in again.');
    }

    try {
      request.user = await this.tokens.verifyAccessToken(token);
    } catch (error) {
      throw (error as Error).name === 'TokenExpiredError'
        ? this.unauthorized(ErrorCode.TOKEN_EXPIRED, 'Your session expired.')
        : this.unauthorized(ErrorCode.UNAUTHORIZED, 'Please sign in again.');
    }
    return true;
  }

  private has(key: string, context: ExecutionContext): boolean {
    return !!this.reflector.getAllAndOverride<boolean>(key, [
      context.getHandler(),
      context.getClass(),
    ]);
  }

  private unauthorized(code: ErrorCode, message: string) {
    return new AppException(HttpStatus.UNAUTHORIZED, code, message);
  }
}
