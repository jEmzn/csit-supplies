import type { RequisitionStatus } from '@prisma/client';
import { AppException } from '../common/errors/app.exception';
import { assertTransition, canTransition, RequisitionAction } from './requisition-status';

describe('requisition status transitions', () => {
  const statuses: RequisitionStatus[] = [
    'PENDING',
    'ACKNOWLEDGED',
    'PREPARED',
    'ASSIGNED',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'RECEIVED',
    'CANCELLED',
  ];
  const allowed: Record<RequisitionAction, RequisitionStatus> = {
    cancel: 'PENDING',
    acknowledge: 'PENDING',
    prepare: 'ACKNOWLEDGED',
    assign: 'PREPARED',
    release: 'ASSIGNED',
    start: 'ASSIGNED',
    deliver: 'OUT_FOR_DELIVERY',
    receive: 'PREPARED',
  };
  const target: Record<RequisitionAction, RequisitionStatus> = {
    cancel: 'CANCELLED',
    acknowledge: 'ACKNOWLEDGED',
    prepare: 'PREPARED',
    assign: 'ASSIGNED',
    release: 'PREPARED',
    start: 'OUT_FOR_DELIVERY',
    deliver: 'DELIVERED',
    receive: 'RECEIVED',
  };

  for (const action of Object.keys(allowed) as RequisitionAction[]) {
    for (const status of statuses) {
      const ok = allowed[action] === status;
      it(`${action} from ${status} -> ${ok ? target[action] : '409'}`, () => {
        expect(canTransition(status, action)).toBe(ok);
        if (ok) {
          expect(assertTransition(status, action)).toBe(target[action]);
        } else {
          try {
            assertTransition(status, action);
            fail('expected 409');
          } catch (e) {
            expect(e).toBeInstanceOf(AppException);
            const ex = e as AppException;
            expect(ex.getStatus()).toBe(409);
            expect(ex.body.error.code).toBe('INVALID_STATUS_TRANSITION');
            expect(ex.body.error.message.length).toBeGreaterThan(0);
          }
        }
      });
    }
  }

  it('cancelling an acknowledged requisition explains why (contract message)', () => {
    expect(() => assertTransition('ACKNOWLEDGED', 'cancel')).toThrow(
      'ไม่สามารถยกเลิกได้ เนื่องจากเจ้าหน้าที่พัสดุรับทราบใบเบิกนี้แล้ว',
    );
  });
});
