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

const purchaseMaterials = (line: QtyLine, additionalCount: number) =>
  `${formatQtyLine(line)}${additionalCount ? ` และอีก ${additionalCount} รายการ` : ''}`;

export const NotificationMessages = {
  newRequisition: (number: string, requesterName: string, items: QtyLine[]) =>
    `ใบเบิกใหม่ ${number} จาก ${requesterName}: ${items.map(formatQtyLine).join(', ')}`,
  requisitionCancelled: (requesterName: string, number: string) =>
    `${requesterName} ยกเลิกใบเบิก ${number}`,
  requisitionAcknowledged: (number: string) => `เจ้าหน้าที่พัสดุรับทราบใบเบิก ${number} แล้ว กำลังจัดเตรียมวัสดุ`,
  requisitionPrepared: (number: string) => `ใบเบิก ${number} จัดเตรียมเสร็จสิ้น สามารถมารับวัสดุได้`,
  newPurchaseRequest: (requesterName: string, line: QtyLine, additionalCount = 0) =>
    `คำขอจัดซื้อใหม่จาก ${requesterName}: ${purchaseMaterials(line, additionalCount)}`,
  purchaseRequestDone: (line: QtyLine, additionalCount = 0) =>
    `คำขอจัดซื้อ ${purchaseMaterials(line, additionalCount)} ดำเนินการเสร็จสิ้นแล้ว`,
  requisitionAutoCreated: (number: string, purchaseCode: string) =>
    `ระบบสร้างใบเบิก ${number} ให้แล้วจากคำขอจัดซื้อ ${purchaseCode} รอเจ้าหน้าที่รับทราบ`,
};
