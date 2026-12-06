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

export const NotificationMessages = {
  newRequisition: (number: string, requesterName: string, items: QtyLine[]) =>
    `ใบเบิกใหม่ ${number} จาก ${requesterName}: ${items.map(formatQtyLine).join(', ')}`,
  requisitionCancelled: (requesterName: string, number: string) =>
    `${requesterName} ยกเลิกใบเบิก ${number}`,
  requisitionAcknowledged: (number: string) => `เจ้าหน้าที่พัสดุรับทราบใบเบิก ${number} แล้ว กำลังจัดเตรียมวัสดุ`,
  requisitionPrepared: (number: string) => `ใบเบิก ${number} จัดเตรียมเสร็จสิ้น สามารถมารับวัสดุได้`,
  newPurchaseRequest: (requesterName: string, line: QtyLine) =>
    `คำขอจัดซื้อใหม่จาก ${requesterName}: ${formatQtyLine(line)}`,
  purchaseRequestDone: (line: QtyLine) => `คำขอจัดซื้อ ${formatQtyLine(line)} ดำเนินการเสร็จสิ้นแล้ว`,
};
