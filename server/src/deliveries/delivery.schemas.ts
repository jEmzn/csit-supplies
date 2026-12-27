import { z } from 'zod';
import { optionalText, paginationShape } from '../common/validation/common-schemas';

export const listDeliveriesSchema = z.object({
  scope: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z
      .enum(['queue', 'mine', 'history'], { error: 'ค่าที่ใช้ได้: queue, mine, history' })
      .default('queue'),
  ),
  ...paginationShape,
});
export type ListDeliveriesQuery = z.output<typeof listDeliveriesSchema>;

/**
 * multipart fields of POST /deliveries/{id}/deliver (the evidence photo comes as a file).
 * A hand-over without a note sends no fields at all, so a missing body counts as empty.
 */
export const deliverSchema = z.preprocess(
  (v) => v ?? {},
  z.object({
    note: optionalText(500),
  }),
);
export type DeliverInput = z.output<typeof deliverSchema>;

export const courierAvailabilitySchema = z.strictObject({
  available: z.boolean({ error: 'กรุณาระบุสถานะพร้อมรับงานหรือไม่พร้อมรับงาน' }),
});
export type CourierAvailabilityInput = z.output<typeof courierAvailabilitySchema>;
