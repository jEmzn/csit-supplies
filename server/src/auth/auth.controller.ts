import { Body, Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { CurrentUser, Public, Roles } from './auth.decorators';
import { AuthService } from './auth.service';
import type { AuthUser } from './auth.types';

const loginSchema = z.object({
  email: z.string({ error: 'กรุณากรอกอีเมล' }).trim().min(1, { error: 'กรุณากรอกอีเมล' }),
  password: z.string({ error: 'กรุณากรอกรหัสผ่าน' }).min(1, { error: 'กรุณากรอกรหัสผ่าน' }),
});

const updateProfileSchema = z
  .strictObject({
    name: z.string().trim().min(1, 'กรุณากรอกชื่อและนามสกุล').max(120).optional(),
    position: z.string().trim().max(120).transform((value) => value || null).nullable().optional(),
  })
  .refine(({ name, position }) => name !== undefined || position !== undefined, {
    message: 'กรุณาระบุข้อมูลที่ต้องการแก้ไข',
  });

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body(new ZodValidationPipe(loginSchema)) body: z.output<typeof loginSchema>) {
    return this.auth.login(body.email, body.password);
  }

  @Get('me')
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }

  @Patch('me')
  @Roles('REQUESTER')
  updateProfile(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: z.output<typeof updateProfileSchema>,
  ): Promise<AuthUser> {
    return this.auth.updateProfile(user.id, body);
  }
}
