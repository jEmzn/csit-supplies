import { z } from 'zod';
import { FundSource } from '@prisma/client';
import {
  idInt,
  optionalText,
  paginationShape,
  positiveInt,
  queryInt,
} from '../common/validation/common-schemas';

/** POST /stock-receipts (BR-14). receivedAt is resolved (null = now, not future) in the service. */
export const createStockReceiptSchema = z.object({
  materialId: idInt(),
  quantity: positiveInt(),
  fundSource: z.enum(FundSource).optional(),
  receivedAt: z.string({ error: 'วันที่รับเข้าไม่ถูกต้อง' }).nullable().optional(),
  note: optionalText(500),
});
export type CreateStockReceiptInput = z.output<typeof createStockReceiptSchema>;

export const listStockReceiptsSchema = z.object({ materialId: queryInt(), ...paginationShape });
export type ListStockReceiptsQuery = z.output<typeof listStockReceiptsSchema>;
