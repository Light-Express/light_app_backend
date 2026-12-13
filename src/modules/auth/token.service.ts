import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { RequestUser } from '../../common/request-user';
import type { AccessTokenPayload } from './auth.types';

/** Signs and checks access tokens. Algorithm, issuer and lifetime are set in AuthModule. */
@Injectable()
export class TokenService {
  constructor(private readonly jwt: JwtService) {}

  signAccessToken(user: RequestUser): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      role: user.role,
      sid: user.sessionId,
    };
    return this.jwt.signAsync(payload);
  }

  async verifyAccessToken(token: string): Promise<RequestUser> {
    const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    return { id: payload.sub, role: payload.role, sessionId: payload.sid };
  }
}
