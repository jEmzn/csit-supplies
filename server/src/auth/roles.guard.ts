import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@prisma/client';
import { AppException } from '../common/errors/app.exception';
import { ROLES_KEY } from './auth.decorators';
import type { AuthUser } from './auth.types';

/** Global guard (runs after JwtAuthGuard): enforces @Roles(...) -> 403 FORBIDDEN (BR-1). */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;
    const user = context.switchToHttp().getRequest<{ user?: AuthUser }>().user;
    if (!user || !roles.includes(user.role)) throw AppException.forbidden();
    return true;
  }
}
