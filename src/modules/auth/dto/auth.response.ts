import { ApiProperty } from '@nestjs/swagger';
import { UserResponseDto } from '../../users/user.response';
import type { AuthSession, Tokens } from '../auth.service';

/** OpenAPI schemas for the auth responses. `implements` keeps them in step with the service types. */
export class TokensDto implements Tokens {
  @ApiProperty({
    type: String,
    description: 'JWT, valid 15 minutes. Send as `Authorization: Bearer …`',
  })
  accessToken: string;

  @ApiProperty({
    type: String,
    description:
      'Opaque, valid 30 days. Rotates on every POST /auth/refresh; store the new one.',
  })
  refreshToken: string;
}

export class AuthSessionDto extends TokensDto implements AuthSession {
  @ApiProperty({ type: UserResponseDto })
  user: UserResponseDto;
}

export class RegisteredDto {
  @ApiProperty({ type: String, format: 'email', example: 'ada@example.com' })
  email: string;
}

export class PendingEmailDto {
  @ApiProperty({
    type: String,
    format: 'email',
    example: 'new@example.com',
    description: 'A code was sent here; the email changes once it is verified',
  })
  pendingEmail: string;
}
