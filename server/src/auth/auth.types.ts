import type { Role } from '@prisma/client';

/** The authenticated user attached to the request by JwtAuthGuard. */
export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  position: string | null;
}

export interface JwtPayload {
  sub: number;
  role: Role;
}
