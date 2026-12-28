import type { PickupPointsResult } from '@prisma/client';

/** Message formats from 03-api-contract.md (GET /notifications). */

export interface QtyLine {
  materialName: string;
  quantity: number;
  unit: string | null;
}

/** "{name} {qty} {unit}" (unit omitted when unknown). */
export function formatQtyLine(line: QtyLine): string {
  return [line.materialName, String(line.quantity), line.unit ?? '']
    .filter((s) => s !== '')
    .join(' ');
}

const thaiShortDate = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "YYYY-MM-DD" calendar date -> "25 ธ.ค. 2569" (no time zone shift: the value has no time). */
export function formatThaiDateOnly(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return thaiShortDate.format(new Date(Date.UTC(y, m - 1, d)));
}

const NO_PICKUP_POINTS: Record<Exclude<PickupPointsResult, 'AWARDED'>, string> = {
  DAILY_CAP: 'วันนี้ได้แต้มมารับเองครบแล้ว',
  MONTHLY_CAP: 'เดือนนี้ได้แต้มมารับเองครบแล้ว',
  NOTHING_ISSUED: 'ใบเบิกนี้ไม่มีวัสดุที่จ่ายจริง',
  BEFORE_START: 'ใบเบิกนี้สร้างก่อนเริ่มใช้ระบบแต้ม',
};

const purchaseMaterials = (line: QtyLine, additionalCount: number) =>
  `${formatQtyLine(line)}${additionalCount ? ` และอีก ${additionalCount} รายการ` : ''}`;

export const NotificationMessages = {
  newRequisition: (number: string, requesterName: string, items: QtyLine[]) =>
    `ใบเบิกวัสดุใหม่ ${number} จาก ${requesterName}: ${items.map(formatQtyLine).join(', ')}`,
  requisitionCancelled: (requesterName: string, number: string) =>
    `${requesterName} ยกเลิกใบเบิกวัสดุ ${number}`,
  requisitionAcknowledged: (number: string) => `เจ้าหน้าที่พัสดุรับทราบใบเบิก ${number} แล้ว กำลังจัดเตรียมวัสดุ`,
  requisitionPrepared: (number: string) => `ใบเบิกวัสดุ ${number} จัดเตรียมเสร็จสิ้น สามารถมารับวัสดุได้`,
  newPurchaseRequest: (requesterName: string, line: QtyLine, additionalCount = 0) =>
    `คำขอจัดซื้อเพิ่มใหม่จาก ${requesterName}: ${purchaseMaterials(line, additionalCount)}`,
  purchaseRequestDone: (line: QtyLine, additionalCount = 0) =>
    `คำขอจัดซื้อเพิ่ม ${purchaseMaterials(line, additionalCount)} ดำเนินการเสร็จสิ้นแล้ว`,
  requisitionPreparedForDelivery: (number: string) =>
    `ใบเบิกวัสดุ ${number} จัดเตรียมเสร็จสิ้น รอผู้จัดส่งวัสดุนำไปส่ง`,
  newDeliveryJob: (number: string, location: string, date: string) =>
    `งานจัดส่งใหม่ ${number}: ส่งที่ ${location} วันที่ ${formatThaiDateOnly(date)}`,
  deliveryStarted: (number: string, courierName: string) =>
    `${courierName} เริ่มจัดส่งวัสดุตามใบเบิก ${number} แล้ว`,
  delivered: (number: string, dropOff: boolean) =>
    dropOff
      ? `ใบเบิกวัสดุ ${number} จัดส่งแล้ว (วางไว้ ณ จุดที่ระบุ ดูรูปหลักฐานได้ในใบเบิก)`
      : `ใบเบิกวัสดุ ${number} จัดส่งถึงมือแล้ว`,
  receiptConfirmedByOfficer: (number: string) =>
    `เจ้าหน้าที่พัสดุยืนยันว่าคุณมารับวัสดุตามใบเบิก ${number} แล้ว กรุณากดยืนยันการรับวัสดุ`,
  receiptConfirmedByRequester: (number: string, requesterName: string) =>
    `${requesterName} ยืนยันว่ารับวัสดุตามใบเบิก ${number} แล้ว กรุณากดยืนยันว่าผู้เบิกมารับแล้ว`,
  supplyReviewReminder: (number: string, count: number) =>
    `ได้รับวัสดุตามใบเบิก ${number} แล้ว รีวิววัสดุที่ยังไม่เคยรีวิวได้ ${count} รายการ`,
  /** A delivery: the courier can always be reviewed, `count` materials may be left too. */
  deliveryReviewReminder: (number: string, count: number) =>
    `จัดส่งวัสดุตามใบเบิก ${number} แล้ว รีวิวผู้จัดส่งได้${
      count > 0 ? ` และรีวิววัสดุที่ยังไม่เคยรีวิวได้ ${count} รายการ` : ''
    }`,
  pickupPoints: (number: string, result: PickupPointsResult, points: number) =>
    result === 'AWARDED'
      ? `ได้รับ ${points} แต้มจากการมารับวัสดุตามใบเบิก ${number}`
      : `ใบเบิก ${number} ไม่ได้แต้มเพิ่ม เพราะ${NO_PICKUP_POINTS[result]}`,
  newRedemption: (requesterName: string, rewardName: string) =>
    `${requesterName} แลกของขวัญ ${rewardName} รอมารับ`,
  redemptionHandedOver: (rewardName: string) => `ได้รับของขวัญ ${rewardName} แล้ว`,
  redemptionCancelled: (rewardName: string, points: number) =>
    `เจ้าหน้าที่พัสดุยกเลิกการแลก ${rewardName} คืน ${points} แต้มให้แล้ว`,
  requisitionAutoCreated: (number: string, purchaseCode: string) =>
    `ระบบสร้างใบเบิกวัสดุ ${number} ให้แล้วจากคำขอจัดซื้อเพิ่ม ${purchaseCode} รอเจ้าหน้าที่พัสดุรับทราบ`,
};
