import { Controller, Get, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { Roles } from '../auth/auth.decorators';
import { ParseIdPipe } from '../common/http/parse-id.pipe';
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

const fiscalYearShape = {
  fiscalYear: z.preprocess(
    toNumber,
    z
      .number({ error: 'กรุณาระบุปีงบประมาณ (ค.ศ. ที่สิ้นสุด)' })
      .int({ error: 'ปีงบประมาณต้องเป็นตัวเลขจำนวนเต็ม (ค.ศ.)' })
      .min(1900, { error: 'ปีงบประมาณไม่ถูกต้อง (ใช้ปี ค.ศ.)' })
      .max(9999, { error: 'ปีงบประมาณไม่ถูกต้อง (ใช้ปี ค.ศ.)' }),
  ),
};
const yearlySchema = z.object(fiscalYearShape);
const breakdownSchema = z.object({
  ...fiscalYearShape,
  month: z.preprocess(
    toNumber,
    z
      .number()
      .int({ error: 'เดือนต้องเป็นตัวเลข 1–12' })
      .min(1, { error: 'เดือนต้องเป็นตัวเลข 1–12' })
      .max(12, { error: 'เดือนต้องเป็นตัวเลข 1–12' })
      .optional(),
  ),
});

@Controller('reports')
@Roles('OFFICER', 'HEAD')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('monthly')
  monthly(@Query(new ZodValidationPipe(monthlySchema)) q: z.output<typeof monthlySchema>) {
    return this.reports.monthly(q.year, q.month);
  }

  /** GET /reports/yearly?fiscalYear=2027 — สรุปทั้งปีงบประมาณ พร้อมมูลค่าและงบประมาณ */
  @Get('yearly')
  yearly(@Query(new ZodValidationPipe(yearlySchema)) q: z.output<typeof yearlySchema>) {
    return this.reports.yearly(q.fiscalYear);
  }

  /** GET /reports/breakdown?fiscalYear=2027[&month=11] — แยกตามผู้เบิกและสถานที่ */
  @Get('breakdown')
  breakdown(@Query(new ZodValidationPipe(breakdownSchema)) q: z.output<typeof breakdownSchema>) {
    return this.reports.breakdown(q.fiscalYear, q.month);
  }

  /** GET /reports/breakdown/requesters/:requesterId?fiscalYear=2027[&month=11] — รายละเอียดของผู้เบิก 1 คน */
  @Get('breakdown/requesters/:requesterId')
  requesterBreakdown(
    @Param('requesterId', ParseIdPipe) requesterId: number,
    @Query(new ZodValidationPipe(breakdownSchema)) q: z.output<typeof breakdownSchema>,
  ) {
    return this.reports.requesterBreakdown(requesterId, q.fiscalYear, q.month);
  }
}
