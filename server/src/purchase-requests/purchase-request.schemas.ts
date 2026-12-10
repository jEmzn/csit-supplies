import { z } from 'zod';
import {
  idInt,
  optionalText,
  paginationShape,
  positiveInt,
  queryText,
} from '../common/validation/common-schemas';
import { bangkokDateString, isValidDateOnly } from '../common/time/bangkok';

const purchaseItemSchema = z
  .object({
    materialId: idInt().nullable().optional(),
    materialName: optionalText(200),
    spec: optionalText(500),
    unit: optionalText(50),
    quantity: positiveInt(),
  })
  .superRefine((v, ctx) => {
    if (v.materialId == null && !v.materialName) {
      ctx.addIssue({
        code: 'custom',
        path: ['materialName'],
        message: 'กรุณาเลือกวัสดุที่มีในระบบ หรือระบุชื่อวัสดุที่ต้องการ',
      });
    }
  });

/** POST /purchase-requests (BR-2, BR-10; neededDate not in the past, Bangkok date). */
export const createPurchaseRequestSchema = purchaseItemSchema
  .safeExtend({
    additionalItems: z.array(purchaseItemSchema).max(49).default([]),
    reason: z
      .string({ error: 'กรุณาระบุเหตุผลการขอจัดซื้อเพิ่ม' })
      .trim()
      .min(1, { error: 'กรุณาระบุเหตุผลการขอจัดซื้อเพิ่ม' })
      .max(500),
    neededDate: z
      .string({ error: 'กรุณาระบุวันที่ต้องการรับ' })
      .refine(isValidDateOnly, { error: 'วันที่ต้องการรับต้องอยู่ในรูปแบบ YYYY-MM-DD' }),
    // Where the materials will be used: copied to the requisition created on DONE (BR-3 rules).
    requisitionType: z.enum(['ROOM_ACTIVITY', 'OFFICIAL'], {
      error: 'กรุณาเลือกประเภทการเบิก (ROOM_ACTIVITY หรือ OFFICIAL)',
    }),
    roomId: idInt().nullable().optional(),
    otherLocation: optionalText(200),
  })
  .superRefine((v, ctx) => {
    if (isValidDateOnly(v.neededDate) && v.neededDate < bangkokDateString(new Date())) {
      ctx.addIssue({ code: 'custom', path: ['neededDate'], message: 'วันที่ต้องการรับต้องไม่เป็นวันในอดีต' });
    }
  });
export type CreatePurchaseRequestInput = z.output<typeof createPurchaseRequestSchema>;

export const updatePurchaseRequestStatusSchema = z.object({
  status: z.enum(['IN_PROGRESS', 'DONE'], { error: 'สถานะที่เปลี่ยนได้คือ IN_PROGRESS หรือ DONE' }),
});
export type UpdatePurchaseRequestStatusInput = z.output<typeof updatePurchaseRequestStatusSchema>;

export const listPurchaseRequestsSchema = z.object({
  month: queryText().refine((v) => v === undefined || /^\d{4}-(0[1-9]|1[0-2])$/.test(v), {
    error: 'รูปแบบเดือนต้องเป็น YYYY-MM',
  }),
  requester: queryText(),
  location: queryText(),
  material: queryText(),
  status: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z
      .enum(['PENDING', 'IN_PROGRESS', 'DONE', 'CANCELLED'], {
        error: 'ค่าที่ใช้ได้: PENDING, IN_PROGRESS, DONE, CANCELLED',
      })
      .optional(),
  ),
  ...paginationShape,
});
export type ListPurchaseRequestsQuery = z.output<typeof listPurchaseRequestsSchema>;
