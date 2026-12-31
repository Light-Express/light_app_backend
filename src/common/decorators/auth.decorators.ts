import { applyDecorators, SetMetadata } from '@nestjs/common';
import { DECORATORS } from '@nestjs/swagger';
import type { UserRole } from '../../domain';

export const IS_PUBLIC_KEY = 'auth:public';
export const IS_OPTIONAL_AUTH_KEY = 'auth:optional';
export const ROLES_KEY = 'auth:roles';

/** The bearer scheme name registered in `common/swagger/swagger.ts`. */
const BEARER = 'bearer';

/** No token needed (login, register, /app/config ...). */
export const Public = () =>
  applyDecorators(
    SetMetadata(IS_PUBLIC_KEY, true),
    // `{}` = no credentials. Overrides the document-wide bearer requirement in Swagger UI.
    SetMetadata(DECORATORS.API_SECURITY, [{}]),
  );

/**
 * Works for guests, and personalises the answer when a token is sent
 * (e.g. /pricing/config returns plan rates to subscribers).
 * A token that is sent but invalid or expired is still rejected, so the app refreshes it.
 */
export const OptionalAuth = () =>
  applyDecorators(
    SetMetadata(IS_OPTIONAL_AUTH_KEY, true),
    // `{}` = anonymous allowed, alongside the bearer token.
    SetMetadata(DECORATORS.API_SECURITY, [{}, { [BEARER]: [] }]),
  );

/** Restrict a route to these roles. */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);
