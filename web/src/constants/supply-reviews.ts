/** ยืนยันการรับวัสดุ (มารับเอง) */
export const RECEIPT_TEXT = {
  officerAction: "ผู้เบิกมารับแล้ว",
  requesterAction: "ยืนยันการรับวัสดุ",
  confirm: "ยืนยันการรับ",
  officerConfirmTitle: "ยืนยันว่าผู้เบิกมารับแล้ว",
  officerConfirmBody: (number: string, requester: string) => `${requester} มารับวัสดุตามใบเบิก ${number} แล้วใช่หรือไม่ เมื่อยืนยันแล้วจะย้อนกลับไม่ได้`,
  requesterConfirmTitle: "ยืนยันการรับวัสดุ",
  requesterConfirmBody: (number: string) => `คุณได้รับวัสดุตามใบเบิก ${number} แล้วใช่หรือไม่ เมื่อยืนยันแล้วจะย้อนกลับไม่ได้`,
  waitingOfficer: "รอเจ้าหน้าที่ยืนยันการรับ",
  waitingRequester: "รอผู้เบิกยืนยันการรับ",
  awaitingFilter: "รอยืนยันการรับ",
} as const;

export const REVIEW_COMMENT_MAX = 500;

export const SUPPLY_REVIEW_TEXT = {
  title: "รีวิววัสดุ",
  edit: "แก้ไข",
  editLabel: (name: string) => `แก้ไขรีวิว ${name}`,
  writeLabel: (name: string) => `รีวิววัสดุ ${name}`,
  rating: "คุณภาพของวัสดุ",
  starOption: (stars: number) => `${stars} ดาว`,
  starsLabel: (stars: number) => `${stars} จาก 5 ดาว`,
  ratingRequired: "กรุณาให้คะแนน 1 ถึง 5 ดาว",
  comment: "ความเห็นเพิ่มเติม",
  commentHint: (length: number) => `ไม่บังคับ (${length}/${REVIEW_COMMENT_MAX} ตัวอักษร)`,
  visibility: "เจ้าหน้าที่พัสดุจะเห็นชื่อและรีวิวของคุณ เพื่อใช้ตัดสินใจซื้อครั้งต่อไป ผู้เบิกคนอื่นไม่เห็น",
  reload: "โหลดรีวิวใหม่",
  save: "บันทึกรีวิว",
  saved: "บันทึกรีวิววัสดุแล้ว",
  count: (count: number) => `(${count} รีวิว)`,
  openList: (name: string, average: string, count: number) => `ดูรีวิว ${name} เฉลี่ย ${average} ดาว จาก ${count} รีวิว`,
  listTitle: (name: string) => `รีวิว ${name}`,
  noComment: "ไม่มีความเห็นเพิ่มเติม",
} as const;

/** รีวิวผู้จัดส่ง (texts shared with material reviews stay in SUPPLY_REVIEW_TEXT) */
export const COURIER_REVIEW_TEXT = {
  title: "รีวิวผู้จัดส่ง",
  edit: "แก้ไขรีวิวผู้จัดส่ง",
  rating: "ความพึงพอใจต่อการจัดส่ง",
  visibility: "เจ้าหน้าที่พัสดุจะเห็นชื่อและรีวิวของคุณ ผู้จัดส่งเห็นเฉพาะดาวและความเห็น ไม่เห็นชื่อคุณ",
  saved: "บันทึกรีวิวผู้จัดส่งแล้ว",
  savedWithPoints: (points: number) => `บันทึกรีวิวผู้จัดส่งแล้ว ได้รับ ${points} แต้ม`,
  savedAtCap: "บันทึกรีวิวผู้จัดส่งแล้ว ครั้งนี้ไม่ได้แต้มเพิ่ม เพราะเดือนนี้ได้แต้มรีวิวผู้จัดส่งครบแล้ว",
  thisDelivery: "รีวิวการจัดส่งครั้งนี้",
  courierRating: "ดาวเฉลี่ยของผู้จัดส่ง",
  none: "ยังไม่มีรีวิว",
  myRating: "ดาวเฉลี่ยของฉัน",
  myList: "รีวิวที่ฉันได้รับ",
} as const;
