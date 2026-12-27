import {
  formatQtyLine,
  formatThaiDateOnly,
  NotificationMessages as M,
} from './notification-messages';

describe('notification messages (03-api-contract)', () => {
  it('NEW_REQUISITION', () => {
    expect(
      M.newRequisition('REQ-202612-0002', 'อ.สมชาย ใจดี', [
        { materialName: 'ปากกาไวท์บอร์ด สีน้ำเงิน', quantity: 2, unit: 'ด้าม' },
        { materialName: 'แปรงลบกระดานไวท์บอร์ด', quantity: 1, unit: 'อัน' },
      ]),
    ).toBe(
      'ใบเบิกวัสดุใหม่ REQ-202612-0002 จาก อ.สมชาย ใจดี: ปากกาไวท์บอร์ด สีน้ำเงิน 2 ด้าม, แปรงลบกระดานไวท์บอร์ด 1 อัน',
    );
  });
  it('REQUISITION_CANCELLED', () => {
    expect(M.requisitionCancelled('อ.สมหญิง รักเรียน', 'REQ-202612-0001')).toBe(
      'อ.สมหญิง รักเรียน ยกเลิกใบเบิกวัสดุ REQ-202612-0001',
    );
  });
  it('REQUISITION_ACKNOWLEDGED / PREPARED', () => {
    expect(M.requisitionAcknowledged('REQ-202612-0001')).toBe(
      'เจ้าหน้าที่พัสดุรับทราบใบเบิก REQ-202612-0001 แล้ว กำลังจัดเตรียมวัสดุ',
    );
    expect(M.requisitionPrepared('REQ-202612-0001')).toBe(
      'ใบเบิกวัสดุ REQ-202612-0001 จัดเตรียมเสร็จสิ้น สามารถมารับวัสดุได้',
    );
  });
  it('NEW_PURCHASE_REQUEST / PURCHASE_REQUEST_DONE', () => {
    const line = { materialName: 'กระดาษ A4 80 แกรม', quantity: 20, unit: 'รีม' };
    expect(M.newPurchaseRequest('อ.สมชาย ใจดี', line)).toBe(
      'คำขอจัดซื้อเพิ่มใหม่จาก อ.สมชาย ใจดี: กระดาษ A4 80 แกรม 20 รีม',
    );
    expect(M.purchaseRequestDone(line)).toBe(
      'คำขอจัดซื้อเพิ่ม กระดาษ A4 80 แกรม 20 รีม ดำเนินการเสร็จสิ้นแล้ว',
    );
  });
  it('omits a missing unit cleanly', () => {
    expect(formatQtyLine({ materialName: 'ปากกาเลเซอร์', quantity: 2, unit: null })).toBe(
      'ปากกาเลเซอร์ 2',
    );
  });
  it('points messages', () => {
    expect(M.pickupPoints('REQ-202612-0002', 'AWARDED', 10)).toBe(
      'ได้รับ 10 แต้มจากการมารับวัสดุตามใบเบิก REQ-202612-0002',
    );
    expect(M.pickupPoints('REQ-202612-0002', 'MONTHLY_CAP', 10)).toBe(
      'ใบเบิก REQ-202612-0002 ไม่ได้แต้มเพิ่ม เพราะเดือนนี้ได้แต้มมารับเองครบแล้ว',
    );
    expect(M.redemptionCancelled('แก้วน้ำ', 40)).toContain('คืน 40 แต้ม');
  });
  it('delivery messages', () => {
    expect(formatThaiDateOnly('2026-12-25')).toBe('25 ธ.ค. 2569');
    expect(M.newDeliveryJob('REQ-202612-0002', 'SC2-201', '2026-12-25')).toBe(
      'งานจัดส่งใหม่ REQ-202612-0002: ส่งที่ SC2-201 วันที่ 25 ธ.ค. 2569',
    );
    expect(M.requisitionPreparedForDelivery('REQ-202612-0002')).toContain('รอผู้จัดส่งวัสดุ');
    expect(M.delivered('REQ-202612-0002', true)).toContain('วางไว้ ณ จุดที่ระบุ');
    expect(M.delivered('REQ-202612-0002', false)).toBe('ใบเบิกวัสดุ REQ-202612-0002 จัดส่งถึงมือแล้ว');
  });
});
