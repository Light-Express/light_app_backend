import { ApiProperty } from '@nestjs/swagger';
import {
  SERVICE_KEYS,
  THEME_PREFS,
  type ServiceKey,
  type ThemePref,
} from '../../domain';
import type { User } from './entities/user.entity';

/** The app's `User` type. Never spread the entity into a response. */
export interface UserResponse {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  avatarUrl: string | null;
  emailVerifiedAt: string | null;
  themePref: ThemePref;
  deletionScheduledFor: string | null;
  waitlist: ServiceKey[];
}

export function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
    themePref: user.themePref,
    deletionScheduledFor: user.deletionScheduledFor?.toISOString() ?? null,
    // Filled in when the waitlist module is built.
    waitlist: [],
  };
}

/** OpenAPI schema for `UserResponse`. `implements` keeps it in step with the interface. */
export class UserResponseDto implements UserResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, example: 'Ada Obi' })
  fullName: string;

  @ApiProperty({ type: String, format: 'email', example: 'ada@example.com' })
  email: string;

  @ApiProperty({ type: String, example: '+2348012345678' })
  phone: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  avatarUrl: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  emailVerifiedAt: string | null;

  @ApiProperty({ enum: THEME_PREFS, example: 'system' })
  themePref: ThemePref;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    example: null,
    description: 'Set while account deletion is pending (30-day grace)',
  })
  deletionScheduledFor: string | null;

  @ApiProperty({ enum: SERVICE_KEYS, isArray: true, example: [] })
  waitlist: ServiceKey[];
}
