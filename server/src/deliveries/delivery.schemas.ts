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

/** multipart fields of POST /deliveries/{id}/deliver (photos come as files). */
export const deliverSchema = z.object({
  handoverResult: z.enum(['HANDED', 'LEFT_AT_SPOT'], { error: 'กรุณาเลือกผลการส่งมอบ' }),
  dropSpot: optionalText(200),
  note: optionalText(500),
});
export type DeliverInput = z.output<typeof deliverSchema>;
