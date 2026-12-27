import type { RequisitionStatus } from '@prisma/client';
import { AppException } from '../common/errors/app.exception';

export type RequisitionAction =
  | 'cancel'
  | 'acknowledge'
  | 'prepare'
  // delivery (UC-10): only for fulfillmentMethod = DELIVERY
  | 'assign'
  | 'release'
  | 'start'
  | 'deliver'
  // pickup (BR-R1): only for fulfillmentMethod = PICKUP, once both sides have confirmed
  | 'receive';

/** The only allowed transitions (01-domain §2 RequisitionStatus + UC-10 delivery). */
export const REQUISITION_TRANSITIONS: Record<
  RequisitionAction,
  { from: RequisitionStatus; to: RequisitionStatus }
> = {
  cancel: { from: 'PENDING', to: 'CANCELLED' },
  acknowledge: { from: 'PENDING', to: 'ACKNOWLEDGED' },
  prepare: { from: 'ACKNOWLEDGED', to: 'PREPARED' },
  assign: { from: 'PREPARED', to: 'ASSIGNED' },
  release: { from: 'ASSIGNED', to: 'PREPARED' },
  start: { from: 'ASSIGNED', to: 'OUT_FOR_DELIVERY' },
  deliver: { from: 'OUT_FOR_DELIVERY', to: 'DELIVERED' },
  receive: { from: 'PREPARED', to: 'RECEIVED' },
};

/** Statuses at or after "prepared" (the prepared document / PDF stays available). */
export const PREPARED_OR_LATER: RequisitionStatus[] = [
  'PREPARED',
  'ASSIGNED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'RECEIVED',
];

const ALREADY_ACKNOWLEDGED = 'ไม่สามารถยกเลิกได้ เนื่องจากเจ้าหน้าที่พัสดุรับทราบใบเบิกนี้แล้ว';
const ALREADY_PREPARED = 'ใบเบิกวัสดุนี้จัดเตรียมเสร็จสิ้นไปแล้ว';
const TAKEN = 'มีผู้จัดส่งรับงานนี้ไปแล้ว';
const STARTED = 'งานจัดส่งนี้เริ่มจัดส่งไปแล้ว';
const DELIVERED = 'งานจัดส่งนี้จัดส่งเสร็จสิ้นไปแล้ว';
const RECEIVED = 'ใบเบิกวัสดุนี้ยืนยันการรับวัสดุครบแล้ว';
const CANCELLED = 'ใบเบิกวัสดุนี้ถูกยกเลิกแล้ว';

const REJECT_MESSAGES: Record<RequisitionAction, Partial<Record<RequisitionStatus, string>>> = {
  cancel: {
    ACKNOWLEDGED: ALREADY_ACKNOWLEDGED,
    PREPARED: ALREADY_ACKNOWLEDGED,
    ASSIGNED: ALREADY_ACKNOWLEDGED,
    OUT_FOR_DELIVERY: ALREADY_ACKNOWLEDGED,
    DELIVERED: ALREADY_ACKNOWLEDGED,
    RECEIVED: ALREADY_ACKNOWLEDGED,
    CANCELLED: 'ใบเบิกวัสดุนี้ถูกยกเลิกไปแล้ว',
  },
  acknowledge: {
    ACKNOWLEDGED: 'ใบเบิกวัสดุนี้ได้รับการรับทราบไปแล้ว',
    PREPARED: 'ใบเบิกวัสดุนี้ได้รับการรับทราบและจัดเตรียมเสร็จสิ้นไปแล้ว',
    ASSIGNED: 'ใบเบิกวัสดุนี้ได้รับการรับทราบและจัดเตรียมเสร็จสิ้นไปแล้ว',
    OUT_FOR_DELIVERY: 'ใบเบิกวัสดุนี้ได้รับการรับทราบและจัดเตรียมเสร็จสิ้นไปแล้ว',
    DELIVERED: 'ใบเบิกวัสดุนี้ได้รับการรับทราบและจัดเตรียมเสร็จสิ้นไปแล้ว',
    RECEIVED: 'ใบเบิกวัสดุนี้ได้รับการรับทราบและจัดเตรียมเสร็จสิ้นไปแล้ว',
    CANCELLED: 'ไม่สามารถรับทราบได้ เนื่องจากผู้เบิกยกเลิกใบเบิกวัสดุนี้แล้ว',
  },
  prepare: {
    PENDING: 'ต้องรับทราบใบเบิกก่อน จึงจะกดจัดเตรียมเสร็จสิ้นได้',
    PREPARED: ALREADY_PREPARED,
    ASSIGNED: ALREADY_PREPARED,
    OUT_FOR_DELIVERY: ALREADY_PREPARED,
    DELIVERED: ALREADY_PREPARED,
    RECEIVED: ALREADY_PREPARED,
    CANCELLED: 'ไม่สามารถจัดเตรียมได้ เนื่องจากใบเบิกวัสดุนี้ถูกยกเลิกแล้ว',
  },
  assign: {
    PENDING: 'ใบเบิกวัสดุนี้ยังจัดเตรียมไม่เสร็จ จึงยังรับงานจัดส่งไม่ได้',
    ACKNOWLEDGED: 'ใบเบิกวัสดุนี้ยังจัดเตรียมไม่เสร็จ จึงยังรับงานจัดส่งไม่ได้',
    ASSIGNED: TAKEN,
    OUT_FOR_DELIVERY: TAKEN,
    DELIVERED: DELIVERED,
    CANCELLED: CANCELLED,
  },
  release: {
    PREPARED: 'งานจัดส่งนี้อยู่ในคิวแล้ว (ยังไม่มีผู้รับงาน)',
    OUT_FOR_DELIVERY: 'เริ่มจัดส่งแล้ว ไม่สามารถคืนงานได้',
    DELIVERED: DELIVERED,
    CANCELLED: CANCELLED,
  },
  start: {
    PREPARED: 'ต้องกดรับงานก่อน จึงจะเริ่มจัดส่งได้',
    OUT_FOR_DELIVERY: STARTED,
    DELIVERED: DELIVERED,
    CANCELLED: CANCELLED,
  },
  deliver: {
    PREPARED: 'ต้องรับงานและเริ่มจัดส่งก่อน จึงจะยืนยันการจัดส่งได้',
    ASSIGNED: 'ต้องกดเริ่มจัดส่งก่อน จึงจะยืนยันการจัดส่งได้',
    DELIVERED: DELIVERED,
    CANCELLED: CANCELLED,
  },
  receive: {
    PENDING: 'ใบเบิกวัสดุนี้ยังจัดเตรียมไม่เสร็จ จึงยังยืนยันการรับวัสดุไม่ได้',
    ACKNOWLEDGED: 'ใบเบิกวัสดุนี้ยังจัดเตรียมไม่เสร็จ จึงยังยืนยันการรับวัสดุไม่ได้',
    RECEIVED: RECEIVED,
    CANCELLED: CANCELLED,
  },
};

export function canTransition(current: RequisitionStatus, action: RequisitionAction): boolean {
  return REQUISITION_TRANSITIONS[action].from === current;
}

/** Returns the target status, or throws 409 INVALID_STATUS_TRANSITION with a Thai reason. */
export function assertTransition(
  current: RequisitionStatus,
  action: RequisitionAction,
): RequisitionStatus {
  if (canTransition(current, action)) return REQUISITION_TRANSITIONS[action].to;
  throw AppException.invalidTransition(
    REJECT_MESSAGES[action][current] ?? 'สถานะใบเบิกปัจจุบันไม่สามารถทำรายการนี้ได้',
  );
}
