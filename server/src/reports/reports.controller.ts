import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { Roles } from '../auth/auth.decorators';
import { ZodValidationPipe } from '../common/validation/zod-validation.pipe';
import { ReportsService } from './reports.service';

const toNumber = (v: unknown) => (v === undefined || v === '' ? undefined : Number(v));
const monthlySchema = z.object({
  year: z.preprocess(
    toNumber,
    z
      .number({ error: 'กรุณาระบุปี (ค.ศ.)' })
      .int({ error: 'ปีต้องเป็นตัวเลขจำนวนเต็ม (ค.ศ.)' })
      .min(1900, { error: 'ปีไม่ถูกต้อง (ใช้ปี ค.ศ.)' })
      .max(9999, { error: 'ปีไม่ถูกต้อง (ใช้ปี ค.ศ.)' }),
  ),
  month: z.preprocess(
    toNumber,
    z
      .number({ error: 'กรุณาระบุเดือน (1–12)' })
      .int({ error: 'เดือนต้องเป็นตัวเลข 1–12' })
      .min(1, { error: 'เดือนต้องเป็นตัวเลข 1–12' })
      .max(12, { error: 'เดือนต้องเป็นตัวเลข 1–12' }),
  ),
});

@Controller('reports')
@Roles('OFFICER')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('monthly')
  monthly(@Query(new ZodValidationPipe(monthlySchema)) q: z.output<typeof monthlySchema>) {
    return this.reports.monthly(q.year, q.month);
  }
}
