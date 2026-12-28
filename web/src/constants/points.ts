import type { PickupPointsResult, PointTransaction } from "@/api/types";

export const REWARD_NAME_MAX = 100;
export const REWARD_DESCRIPTION_MAX = 300;
export const REWARD_NUMBER_MAX = 1_000_000;

const number = new Intl.NumberFormat("th-TH");
export const formatPoints = (points: number) => number.format(points);

export const POINTS_TEXT = {
  menu: "แต้มสะสม",
  officerMenu: "ของขวัญ",
  points: (points: number) => `${formatPoints(points)} แต้ม`,
  signedPoints: (points: number) => `${points > 0 ? "+" : "−"}${formatPoints(Math.abs(points))}`,

  /* requester */
  balance: "แต้มคงเหลือ",
  howToEarn: "วิธีได้แต้ม",
  earnPickup: (points: number) => `มารับวัสดุเอง ได้ ${formatPoints(points)} แต้ม`,
  earnPickupDetails: (daily: number, monthly: number) => `นับเมื่อคุณและเจ้าหน้าที่ยืนยันการรับครบทั้งสองฝ่าย ไม่เกินวันละ ${daily} ครั้ง และเดือนละ ${monthly} ครั้ง`,
  earnedThisMonth: (earned: number, cap: number) => `เดือนนี้ได้แล้ว ${earned} จาก ${cap} ครั้ง`,
  earnedToday: "วันนี้ได้แต้มครบแล้ว",
  earnReview: (points: number) => `รีวิววัสดุครั้งแรก ได้ ${formatPoints(points)} แต้มต่อวัสดุ`,
  earnReviewDetails: "ได้เท่ากันไม่ว่าจะให้กี่ดาว แก้รีวิวภายหลังไม่ได้แต้มเพิ่ม",
  earnCourierReview: (points: number) => `รีวิวผู้จัดส่ง ได้ ${formatPoints(points)} แต้มต่อใบเบิก`,
  earnCourierReviewDetails: (monthly: number) => `ใบที่จัดส่งแล้ว ไม่เกินเดือนละ ${monthly} ครั้ง ได้เท่ากันไม่ว่าจะให้กี่ดาว`,
  rewardsTab: "ของขวัญ",
  redemptionsTab: "การแลกของฉัน",
  historyTab: "ประวัติแต้ม",
  noRewards: "ยังไม่มีของขวัญให้แลก",
  left: (stock: number) => `เหลือ ${formatPoints(stock)} ชิ้น`,
  soldOut: "หมด",
  redeem: "แลก",
  redeemLabel: (name: string) => `แลก ${name}`,
  missing: (points: number) => `ขาดอีก ${formatPoints(points)} แต้ม`,
  redeemTitle: "ยืนยันการแลกของขวัญ",
  redeemBody: (name: string, cost: number, left: number) => `ใช้ ${formatPoints(cost)} แต้มแลก ${name} 1 ชิ้น หลังแลกจะเหลือ ${formatPoints(left)} แต้ม ใช่หรือไม่`,
  redeemHint: "แลกแล้วมารับที่เจ้าหน้าที่พัสดุ ยกเลิกได้ก่อนรับของ",
  redeemConfirm: "ยืนยันแลก",
  redeemed: (name: string) => `แลก ${name} แล้ว มารับได้ที่เจ้าหน้าที่พัสดุ`,
  noRedemptions: "ยังไม่เคยแลกของขวัญ",
  noHistory: "ยังไม่มีประวัติแต้ม",
  noHistoryDetails: "มารับวัสดุเอง รีวิววัสดุ หรือรีวิวผู้จัดส่งเพื่อเริ่มสะสมแต้ม",
  reward: "ของขวัญ",
  pointsUsed: "แต้มที่ใช้",
  redeemedOn: "วันที่แลก",
  activity: "รายการ",
  date: "วันที่",
  pointsColumn: "แต้ม",
  actions: "จัดการ",
  cancel: "ยกเลิกการแลก",
  cancelTitle: "ยกเลิกการแลกของขวัญ",
  cancelBody: (name: string, points: number) => `ยกเลิกการแลก ${name} และคืน ${formatPoints(points)} แต้มใช่หรือไม่`,
  cancelled: (points: number) => `ยกเลิกแล้ว คืน ${formatPoints(points)} แต้ม`,
  reviewSaved: (points: number) => `บันทึกรีวิววัสดุแล้ว ได้รับ ${formatPoints(points)} แต้ม`,
  viewPoints: "ดูแต้มสะสม",

  /* officer */
  officerTitle: "ของขวัญและการแลก",
  pendingTab: "รอมอบ",
  allRedemptionsTab: "ประวัติการแลก",
  manageTab: "จัดการของขวัญ",
  noPending: "ไม่มีของขวัญที่รอมอบ",
  handOver: "มอบแล้ว",
  cancelLabel: (name: string, requester?: string) => `ยกเลิกการแลก ${name}${requester ? ` ของ ${requester}` : ""}`,
  handOverLabel: (name: string, requester: string) => `มอบ ${name} ให้ ${requester} แล้ว`,
  handOverTitle: "ยืนยันว่ามอบของขวัญแล้ว",
  handOverBody: (name: string, requester: string) => `มอบ ${name} ให้ ${requester} แล้วใช่หรือไม่ เมื่อยืนยันแล้วจะย้อนกลับไม่ได้`,
  handedOver: "บันทึกการมอบแล้ว",
  officerCancelBody: (name: string, requester: string, points: number) => `ยกเลิกการแลก ${name} ของ ${requester} และคืน ${formatPoints(points)} แต้มให้ใช่หรือไม่`,
  addReward: "เพิ่มของขวัญ",
  editReward: "แก้ไขของขวัญ",
  edit: "แก้ไข",
  editLabel: (name: string) => `แก้ไข ${name}`,
  close: "ปิดให้แลก",
  closeLabel: (name: string) => `ปิดให้แลก ${name}`,
  open: "เปิดให้แลก",
  openLabel: (name: string) => `เปิดให้แลก ${name}`,
  isOpen: "เปิดให้แลกอยู่",
  isClosed: "ปิดอยู่",
  noRewardsYet: "ยังไม่มีของขวัญ",
  noRewardsYetDetails: "เพิ่มของขวัญเพื่อให้ผู้เบิกใช้แต้มแลก",
  name: "ชื่อของขวัญ",
  description: "รายละเอียด",
  optional: "ไม่บังคับ",
  cost: "แต้มที่ใช้แลก",
  stock: "จำนวนที่แลกได้",
  stockHint: "ไม่รวมชิ้นที่จองรอรับแล้ว",
  save: "บันทึกของขวัญ",
  saved: "บันทึกของขวัญแล้ว",
  nameRequired: "กรุณากรอกชื่อของขวัญ",
  costInvalid: "กรุณากรอกจำนวนเต็มตั้งแต่ 1 ถึง 1,000,000",
  stockInvalid: "กรุณากรอกจำนวนเต็มตั้งแต่ 0 ถึง 1,000,000",
} as const;

export const PICKUP_POINTS_NOTE: Record<PickupPointsResult, string> = {
  AWARDED: "ได้แต้มจากการมารับวัสดุเองแล้ว",
  DAILY_CAP: "ครั้งนี้ไม่ได้แต้มเพิ่ม เพราะวันนี้ได้แต้มมารับเองครบแล้ว",
  MONTHLY_CAP: "ครั้งนี้ไม่ได้แต้มเพิ่ม เพราะเดือนนี้ได้แต้มมารับเองครบแล้ว",
  NOTHING_ISSUED: "ครั้งนี้ไม่ได้แต้มเพิ่ม เพราะใบเบิกนี้ไม่มีวัสดุที่จ่ายจริง",
  BEFORE_START: "ครั้งนี้ไม่ได้แต้มเพิ่ม เพราะใบเบิกนี้สร้างก่อนเริ่มใช้ระบบแต้ม",
};

/** What a row of the points history is about (the requisition number is shown as a link). */
export const TRANSACTION_TEXT: Record<PointTransaction["type"], (t: PointTransaction) => string> = {
  PICKUP: () => "มารับวัสดุเอง",
  SUPPLY_REVIEW: (t) => `รีวิววัสดุ ${t.materialName ?? ""}`.trim(),
  COURIER_REVIEW: () => "รีวิวผู้จัดส่ง",
  REDEMPTION: (t) => `แลก ${t.rewardName ?? ""}`.trim(),
  REDEMPTION_REFUND: (t) => `คืนแต้มจากการยกเลิก ${t.rewardName ?? ""}`.trim(),
};
