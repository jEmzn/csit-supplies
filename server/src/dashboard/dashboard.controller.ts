import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { DashboardService } from './dashboard.service';

const AMOUNT_MSG = 'งบประมาณต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป ทศนิยมไม่เกิน 2 ตำแหน่ง';
const amountField = z
  .number({ error: AMOUNT_MSG })
  .min(0, { error: AMOUNT_MSG })
  .max(1_000_000_000, { error: 'งบประมาณต้องไม่เกิน 1,000,000,000 บาท' })
  .refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-4, { error: AMOUNT_MSG })
  .nullable();
/** null = ยังไม่ทราบงบของแหล่งเงินนั้น */
const budgetSchema = z.object({ stateBudget: amountField, revenue: amountField });
const FY_MSG = 'ปีงบประมาณไม่ถูกต้อง (ใช้ปี ค.ศ.)';
const fiscalYearParam = z.coerce
  .number({ error: FY_MSG })
  .int({ error: FY_MSG })
  .min(1900, { error: FY_MSG })
  .max(9999, { error: FY_MSG });

@Controller('dashboard')
@Roles('HEAD')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** GET /dashboard — HEAD (หัวหน้าภาควิชา) only. */
  @Get()
  summary() {
    return this.dashboard.summary();
  }

  /** PUT /dashboard/budget/:fiscalYear { stateBudget, revenue } — HEAD only. */
  @Put('budget/:fiscalYear')
  setBudget(
    @Param('fiscalYear', new ZodValidationPipe(fiscalYearParam)) fiscalYear: number,
    @Body(new ZodValidationPipe(budgetSchema)) body: z.output<typeof budgetSchema>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.dashboard.setBudget(fiscalYear, body, user.id);
  }
}
