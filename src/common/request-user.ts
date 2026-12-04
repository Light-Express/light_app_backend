import type { Request } from 'express';
import type { UserRole } from '../domain';

/** What the access token proves. Load anything else from the database. */
export interface RequestUser {
  id: string;
  role: UserRole;
  sessionId: string;
}

export type AuthenticatedRequest = Request & { user?: RequestUser };
