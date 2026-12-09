export const MATERIALS_TEXT = {
  requestedQuantityLabel: (materialName: string) => `จำนวนที่ขอเบิก ${materialName}`,
  outOfStock: "หมด",
  decreaseQuantity: (materialName: string) => `ลดจำนวน ${materialName}`,
  increaseQuantity: (materialName: string) => `เพิ่มจำนวน ${materialName}`,
  addToCart: (materialName: string) => `เพิ่ม ${materialName} ลงในตะกร้า`,
  sortByName: "ชื่อ ก–ฮ",
  sortByFrequency: "ความถี่",
  sortBy: "เรียงตาม",
  filter: "กรอง",
  filters: "กรองวัสดุ",
  noMatchingMaterials: "ไม่พบวัสดุที่ค้นหา",
  noMatchingMaterialsDetails: "ลองเปลี่ยนคำค้นหาหรือหมวดหมู่วัสดุ",
} as const;
