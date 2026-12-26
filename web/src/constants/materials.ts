export const MATERIAL_CATEGORY_NAME = {
  stationery: "เครื่องเขียน",
  paper: "กระดาษ",
  electronics: "อุปกรณ์คอมพิวเตอร์และไฟฟ้า",
  household: "วัสดุงานบ้านงานครัว",
} as const;

export const MATERIALS_TEXT = {
  requestedQuantityLabel: (materialName: string) => `จำนวนที่ขอเบิก ${materialName}`,
  outOfStock: "หมด",
  outOfStockGroup: "วัสดุหมด",
  decreaseQuantity: (materialName: string) => `ลดจำนวน ${materialName}`,
  increaseQuantity: (materialName: string) => `เพิ่มจำนวน ${materialName}`,
  addToCart: (materialName: string) => `เพิ่ม ${materialName} ลงในตะกร้า`,
  sortByName: "ชื่อ ก–ฮ",
  sortByFrequency: "ความถี่",
  sortBy: "เรียงตาม",
  filter: "กรอง",
  filters: "กรองวัสดุ",
  viewLabel: "มุมมองรายการวัสดุ",
  gridView: "แสดงแบบการ์ด",
  listView: "แสดงแบบรายการ",
  balance: "คงเหลือ",
  available: "เบิกได้",
  noMatchingMaterials: "ไม่พบวัสดุที่ค้นหา",
  noMatchingMaterialsDetails: "ลองเปลี่ยนคำค้นหาหรือหมวดหมู่วัสดุ",
} as const;
