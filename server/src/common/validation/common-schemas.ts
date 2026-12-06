import { z } from 'zod';
import './zod-setup';

const POSITIVE_INT_MSG = 'จำนวนต้องเป็นจำนวนเต็มบวก';

/** Integer >= 1 in a JSON body (BR-2). */
export const positiveInt = (message = POSITIVE_INT_MSG) =>
  z.number({ error: message }).int({ error: message }).min(1, { error: message });

/** Integer id in a JSON body. */
export const idInt = () => z.number({ error: 'ต้องเป็นรหัสตัวเลข' }).int({ error: 'ต้องเป็นรหัสตัวเลข' });

/**
 * Optional free-text field: trims, and turns "" into null (contract: empty = null).
 */
export const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => {
      if (v === undefined || v === null) return null;
      const t = v.trim();
      return t.length === 0 ? null : t;
    });

/** Query-string integer (strings are converted); empty/absent -> undefined. */
export const queryInt = () =>
  z.preprocess(
    (v) => (v === undefined || v === '' ? undefined : typeof v === 'string' ? Number(v) : v),
    z.number({ error: 'ต้องเป็นตัวเลขจำนวนเต็ม' }).int({ error: 'ต้องเป็นตัวเลขจำนวนเต็ม' }).optional(),
  );

/** Query-string trimmed text; empty -> undefined. */
export const queryText = () =>
  z.preprocess(
    (v) =>
      typeof v === 'string' && v.trim() === '' ? undefined : typeof v === 'string' ? v.trim() : v,
    z.string().optional(),
  );

/** Query-string boolean ("true"/"1" | "false"/"0"). */
export const queryBool = () =>
  z.preprocess(
    (v) => {
      if (v === undefined || v === '') return undefined;
      if (v === 'true' || v === '1') return true;
      if (v === 'false' || v === '0') return false;
      return v;
    },
    z.boolean({ error: 'ต้องเป็น true หรือ false' }).optional(),
  );

/** page / pageSize shared by every paginated list. */
export const paginationShape = {
  page: z.preprocess(
    (v) => (v === undefined || v === '' ? undefined : Number(v)),
    z
      .number({ error: 'ต้องเป็นตัวเลขจำนวนเต็ม' })
      .int({ error: 'ต้องเป็นตัวเลขจำนวนเต็ม' })
      .min(1)
      .default(1),
  ),
  pageSize: z.preprocess(
    (v) => (v === undefined || v === '' ? undefined : Number(v)),
    z
      .number({ error: 'ต้องเป็นตัวเลขจำนวนเต็ม' })
      .int({ error: 'ต้องเป็นตัวเลขจำนวนเต็ม' })
      .min(1)
      .max(100)
      .default(20),
  ),
};
export const paginationSchema = z.object(paginationShape);
export type Pagination = z.output<typeof paginationSchema>;
