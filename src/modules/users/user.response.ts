import type { ServiceKey, ThemePref } from '../../domain';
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
