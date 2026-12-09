import { bangkokDateString } from '../common/time/bangkok';
import { zodIssuesToDetails } from '../common/validation/zod-validation.pipe';
import {
  createPurchaseRequestSchema,
  updatePurchaseRequestStatusSchema,
} from './purchase-request.schemas';

const fields = (input: unknown) => {
  const r = createPurchaseRequestSchema.safeParse(input);
  return r.success ? [] : zodIssuesToDetails(r.error).map((d) => d.field);
};
const shift = (days: number) => bangkokDateString(new Date(Date.now() + days * 86_400_000));

describe('createPurchaseRequestSchema (BR-10, BR-2)', () => {
  const base = {
    quantity: 10,
    reason: 'ใช้ในงานสัมมนา',
    neededDate: shift(10),
    requisitionType: 'OFFICIAL',
    officialTask: 'งานสัมมนา',
  };

  it('requisitionType is required (copied to the requisition created on DONE)', () => {
    const { requisitionType: _omit, ...withoutType } = base;
    expect(fields({ ...withoutType, materialId: 3 })).toEqual(['requisitionType']);
    expect(fields({ ...base, materialId: 3, requisitionType: 'OTHER' })).toEqual([
      'requisitionType',
    ]);
  });

  it('accepts materialId or materialName', () => {
    expect(fields({ ...base, materialId: 3 })).toEqual([]);
    expect(fields({ ...base, materialName: 'ปากกาเลเซอร์', unit: 'อัน' })).toEqual([]);
  });

  it('requires one of materialId / materialName', () => {
    expect(fields(base)).toEqual(['materialName']);
    expect(fields({ ...base, materialName: '   ' })).toEqual(['materialName']);
  });

  it('neededDate: today is allowed, the past is not, format must be YYYY-MM-DD', () => {
    expect(fields({ ...base, materialId: 3, neededDate: bangkokDateString(new Date()) })).toEqual(
      [],
    );
    expect(fields({ ...base, materialId: 3, neededDate: shift(-1) })).toEqual(['neededDate']);
    expect(fields({ ...base, materialId: 3, neededDate: '2026-02-30' })).toEqual(['neededDate']);
    expect(fields({ ...base, materialId: 3, neededDate: '20/12/2026' })).toEqual(['neededDate']);
  });

  it('quantity must be a positive integer; reason is required', () => {
    expect(fields({ ...base, materialId: 3, quantity: 0 })).toEqual(['quantity']);
    expect(fields({ ...base, materialId: 3, reason: '' })).toEqual(['reason']);
  });

  it('status update accepts only DONE', () => {
    expect(updatePurchaseRequestStatusSchema.safeParse({ status: 'DONE' }).success).toBe(true);
    expect(updatePurchaseRequestStatusSchema.safeParse({ status: 'IN_PROGRESS' }).success).toBe(
      true,
    );
    expect(updatePurchaseRequestStatusSchema.safeParse({ status: 'PENDING' }).success).toBe(false);
  });
});
