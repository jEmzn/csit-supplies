export const VALIDATION_TEXT = {
  selectMaterialFromList: "กรุณาเลือกวัสดุจากรายการ",
  materialNameRequired: "กรุณากรอกชื่อวัสดุที่ต้องการ",
  reasonRequired: "กรุณาระบุเหตุผล",
  neededDateRequired: "กรุณาระบุวันที่ต้องการรับ",
  neededDateInPast: "วันที่ต้องการรับต้องไม่เป็นวันที่ผ่านมาแล้ว",
  materialRequired: "กรุณาเลือกวัสดุ",
  receivedDateRequired: "กรุณาระบุวันที่รับเข้า",
  receivedDateInFuture: "วันที่รับเข้าต้องไม่เป็นวันในอนาคต",
  nonNegativeQuantityRequired: "กรอกจำนวนเต็มตั้งแต่ 0",
  purchaseCoveredByStock: (available: number, unit: string) =>
    `ยอดที่เบิกได้ยังมี ${available}${unit ? ` ${unit}` : ""} จำนวนที่ขอจัดซื้อเพิ่มต้องมากกว่ายอดที่เบิกได้`,
  issuedQuantityTooHigh: (requestedQty: number) => `ไม่เกินจำนวนที่ขอเบิก (${requestedQty})`,
} as const;
