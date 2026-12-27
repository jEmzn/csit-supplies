import { z } from 'zod';
import { bangkokDateString, isValidDateOnly } from '../common/time/bangkok';
import {
  idInt,
  optionalText,
  paginationShape,
  positiveInt,
  queryText,
} from '../common/validation/common-schemas';

const REQUISITION_STATUSES = [
  'PENDING',
  'ACKNOWLEDGED',
  'PREPARED',
  'ASSIGNED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;

export const updateRequisitionLocationSchema = z.object({
  roomId: idInt().nullable().optional(),
  otherLocation: optionalText(200),
});
export type UpdateRequisitionLocationInput = z.output<typeof updateRequisitionLocationSchema>;

const timeOfDay = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, {
  error: 'เวลาจัดส่งต้องอยู่ในรูปแบบ HH:MM',
});

/**
 * Delivery details (UC-03 delivery extension). Location: roomId OR otherLocation
 * (checked in resolveDelivery); date must be today or later in Bangkok.
 */
export const deliveryRequestSchema = z
  .object({
    roomId: idInt().nullable().optional(),
    otherLocation: optionalText(200),
    date: z
      .string({ error: 'กรุณาระบุวันที่ต้องการรับของ' })
      .refine(isValidDateOnly, { error: 'วันที่ต้องการรับของต้องอยู่ในรูปแบบ YYYY-MM-DD' }),
    slot: z.enum(['MORNING', 'AFTERNOON', 'ANY'], { error: 'กรุณาเลือกช่วงเวลา' }),
    startTime: timeOfDay.optional(),
    endTime: timeOfDay.optional(),
    handoverMethod: z.enum(['HAND_OVER', 'DROP_OFF'], {
      error: 'กรุณาเลือกวิธีส่งมอบ',
    }),
    note: optionalText(500),
  })
  .superRefine((v, ctx) => {
    if (isValidDateOnly(v.date) && v.date < bangkokDateString(new Date())) {
      ctx.addIssue({ code: 'custom', path: ['date'], message: 'วันที่ต้องการรับของต้องไม่เป็นวันในอดีต' });
    }
    if (v.startTime === undefined && v.endTime !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['startTime'], message: 'กรุณาระบุเวลาเริ่มต้น' });
    }
    if (v.startTime !== undefined && v.endTime === undefined) {
      ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'กรุณาระบุเวลาสิ้นสุด' });
    }
    if (v.startTime !== undefined && v.endTime !== undefined && v.endTime <= v.startTime) {
      ctx.addIssue({ code: 'custom', path: ['endTime'], message: 'เวลาสิ้นสุดต้องหลังเวลาเริ่มต้น' });
    }
  });
export type DeliveryRequestInput = z.output<typeof deliveryRequestSchema>;

/** Stage 1 of POST /requisitions validation (shape + BR-2 + BR-4). */
export const createRequisitionSchema = z
  .object({
    type: z.enum(['ROOM_ACTIVITY', 'OFFICIAL'], {
      error: 'กรุณาเลือกประเภทการเบิก (ROOM_ACTIVITY หรือ OFFICIAL)',
    }),
    ...updateRequisitionLocationSchema.shape,
    purpose: optionalText(500),
    fulfillmentMethod: z
      .enum(['PICKUP', 'DELIVERY'], { error: 'กรุณาเลือกวิธีรับวัสดุ (PICKUP หรือ DELIVERY)' })
      .default('PICKUP'),
    delivery: deliveryRequestSchema.nullable().optional(),
    items: z
      .array(z.object({ materialId: idInt(), requestedQty: positiveInt() }), {
        error: 'กรุณาเพิ่มรายการวัสดุ',
      })
      .min(1, { error: 'กรุณาเพิ่มรายการวัสดุอย่างน้อย 1 รายการ' }),
  })
  .superRefine((value, ctx) => {
    if (value.fulfillmentMethod === 'DELIVERY' && !value.delivery) {
      ctx.addIssue({ code: 'custom', path: ['delivery'], message: 'กรุณาระบุข้อมูลการจัดส่ง' });
    }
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
