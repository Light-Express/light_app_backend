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

/** Fields `UsersService.update` may change. Fields left `undefined` are not touched. */
export type UserChanges = Partial<Omit<User, 'id'>>;
