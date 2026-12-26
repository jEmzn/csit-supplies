import { z } from 'zod';
import {
  idInt,
  optionalText,
  paginationShape,
  positiveInt,
  queryText,
} from '../common/validation/common-schemas';

const REQUISITION_STATUSES = ['PENDING', 'ACKNOWLEDGED', 'PREPARED', 'CANCELLED'] as const;

export const updateRequisitionLocationSchema = z.object({
  roomId: idInt().nullable().optional(),
  otherLocation: optionalText(200),
});
export type UpdateRequisitionLocationInput = z.output<typeof updateRequisitionLocationSchema>;

/** Stage 1 of POST /requisitions validation (shape + BR-2 + BR-4). */
export const createRequisitionSchema = z
  .object({
    type: z.enum(['ROOM_ACTIVITY', 'OFFICIAL'], {
      error: 'กรุณาเลือกประเภทการเบิก (ROOM_ACTIVITY หรือ OFFICIAL)',
    }),
    ...updateRequisitionLocationSchema.shape,
    purpose: optionalText(500),
    items: z
      .array(z.object({ materialId: idInt(), requestedQty: positiveInt() }), {
        error: 'กรุณาเพิ่มรายการวัสดุ',
      })
      .min(1, { error: 'กรุณาเพิ่มรายการวัสดุอย่างน้อย 1 รายการ' }),
  })
  .superRefine((value, ctx) => {
    // BR-4: the same material may appear only once per requisition
    const seen = new Set<number>();
    value.items.forEach((item, index) => {
      if (seen.has(item.materialId)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'materialId'],
          message: 'วัสดุนี้มีอยู่ในใบเบิกวัสดุแล้ว (ห้ามเลือกวัสดุซ้ำ)',
        });
      }
      seen.add(item.materialId);
    });
  });
export type CreateRequisitionInput = z.output<typeof createRequisitionSchema>;

export const FUND_SOURCES = ['STATE_BUDGET', 'REVENUE'] as const;

export const acknowledgeSchema = z.object({
  fundSource: z.enum(FUND_SOURCES, {
    error: 'กรุณาเลือกแหล่งเงิน (งบประมาณแผ่นดิน หรือเงินรายได้)',
  }),
  items: z
    .array(
      z.object({
        materialId: idInt(),
        issuedQty: z
          .number({ error: 'จำนวนที่จ่ายจริงต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป' })
          .int({ error: 'จำนวนที่จ่ายจริงต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป' })
          .min(0, { error: 'จำนวนที่จ่ายจริงต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป' }),
      }),
      { error: 'กรุณาระบุจำนวนที่จ่ายจริง' },
    )
    .min(1, { error: 'กรุณาระบุจำนวนที่จ่ายจริงให้ครบทุกรายการ' }),
});
export type AcknowledgeInput = z.output<typeof acknowledgeSchema>;

export const listRequisitionsSchema = z.object({
  month: queryText().refine((v) => v === undefined || /^\d{4}-(0[1-9]|1[0-2])$/.test(v), {
    error: 'รูปแบบเดือนต้องเป็น YYYY-MM',
  }),
  requester: queryText(),
  location: queryText(),
  number: queryText(),
  status: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z
      .enum(REQUISITION_STATUSES, { error: `ค่าที่ใช้ได้: ${REQUISITION_STATUSES.join(', ')}` })
      .optional(),
  ),
  ...paginationShape,
});
export type ListRequisitionsQuery = z.output<typeof listRequisitionsSchema>;

export const mineSchema = z.object({ ...paginationShape });
