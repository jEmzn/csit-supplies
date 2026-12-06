import { z } from 'zod';
import { AppException } from '../errors/app.exception';
import { formatPath, ZodValidationPipe } from './zod-validation.pipe';
import { paginationSchema, queryBool } from './common-schemas';

describe('ZodValidationPipe', () => {
  it('formats paths like the contract (items[0].requestedQty)', () => {
    expect(formatPath(['items', 0, 'requestedQty'])).toBe('items[0].requestedQty');
    expect(formatPath([])).toBe('body');
  });

  it('throws 400 VALIDATION_ERROR with Thai details', () => {
    const pipe = new ZodValidationPipe(z.object({ name: z.string() }));
    try {
      pipe.transform({});
      fail('should throw');
    } catch (e) {
      const ex = e as AppException;
      expect(ex.getStatus()).toBe(400);
      expect(ex.body).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'ข้อมูลไม่ถูกต้อง',
          details: [{ field: 'name', message: 'กรุณากรอกข้อมูล' }],
        },
      });
    }
  });

  it('pagination defaults and bounds', () => {
    expect(paginationSchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(paginationSchema.parse({ page: '2', pageSize: '5' })).toEqual({ page: 2, pageSize: 5 });
    expect(paginationSchema.safeParse({ page: '0' }).success).toBe(false);
    expect(paginationSchema.safeParse({ pageSize: 'abc' }).success).toBe(false);
  });

  it('query booleans', () => {
    const s = z.object({ unread: queryBool() });
    expect(s.parse({ unread: 'true' })).toEqual({ unread: true });
    expect(s.parse({ unread: '0' })).toEqual({ unread: false });
    expect(s.safeParse({ unread: 'maybe' }).success).toBe(false);
  });
});
