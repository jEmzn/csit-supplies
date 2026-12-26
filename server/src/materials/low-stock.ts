/**
 * วัสดุ "ใกล้หมด" เมื่อยอดคงเหลือ (balance) ไม่เกินจุดสั่งซื้อขั้นต่ำของวัสดุนั้น
 * วัสดุที่หมดแล้ว (balance = 0) ถือว่าใกล้หมดเสมอ แม้ตั้งจุดสั่งซื้อเป็น 0
 */
export function isLowStock(balance: number, reorderPoint: number): boolean {
  return balance <= Math.max(reorderPoint, 0);
}
