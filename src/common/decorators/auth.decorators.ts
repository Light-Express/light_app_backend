import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '../../domain';

export const IS_PUBLIC_KEY = 'auth:public';
export const IS_OPTIONAL_AUTH_KEY = 'auth:optional';
export const ROLES_KEY = 'auth:roles';

/** No token needed (login, register, /app/config ...). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Works for guests, and personalises the answer when a token is sent
 * (e.g. /pricing/config returns plan rates to subscribers).
 * A token that is sent but invalid or expired is still rejected, so the app refreshes it.
 */
export const OptionalAuth = () => SetMetadata(IS_OPTIONAL_AUTH_KEY, true);

/** Restrict a route to these roles. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
