/** Error codes exactly as defined by components.schemas.ErrorCode in openapi.yaml. */
export const ErrorCode = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  INSUFFICIENT_AVAILABLE: 'INSUFFICIENT_AVAILABLE',
  INVALID_STATUS_TRANSITION: 'INVALID_STATUS_TRANSITION',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

/** Default Thai messages (FE shows `message` as-is). */
export const DefaultMessage: Record<ErrorCode, string> = {
  VALIDATION_ERROR: 'ข้อมูลไม่ถูกต้อง',
  INVALID_CREDENTIALS: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
  UNAUTHORIZED: 'กรุณาเข้าสู่ระบบ',
  FORBIDDEN: 'คุณไม่มีสิทธิ์ใช้งานส่วนนี้',
  NOT_FOUND: 'ไม่พบข้อมูล',
  INSUFFICIENT_AVAILABLE: 'มีวัสดุบางรายการที่ยอดที่เบิกได้ไม่พอ กรุณาปรับจำนวน',
  INVALID_STATUS_TRANSITION: 'สถานะปัจจุบันไม่สามารถทำรายการนี้ได้',
  INTERNAL_ERROR: 'เกิดข้อผิดพลาด กรุณาลองใหม่',
};
