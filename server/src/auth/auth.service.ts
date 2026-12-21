import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AppException } from '../common/errors/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser, JwtPayload } from './auth.types';

export function toUserDto(
  user: Pick<User, 'id' | 'name' | 'email' | 'role' | 'position'>,
): AuthUser {
  // passwordHash is never exported
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    position: user.position ?? null,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string): Promise<{ token: string; user: AuthUser }> {
    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw AppException.invalidCredentials();
    }
    const payload: JwtPayload = { sub: user.id, role: user.role };
    const token = await this.jwt.signAsync(payload);
    return { token, user: toUserDto(user) };
  }

  async updateProfile(id: number, data: { name?: string; position?: string | null }): Promise<AuthUser> {
    const user = await this.prisma.user.update({
      where: { id },
      data: { name: data.name, position: data.position },
    });
    return toUserDto(user);
  }
}
