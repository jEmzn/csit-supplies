import type { RequisitionStatus } from '@prisma/client';
import { AppException } from '../common/errors/app.exception';

export type RequisitionAction = 'cancel' | 'acknowledge' | 'prepare';

/** The only allowed transitions (01-domain §2 RequisitionStatus). */
export const REQUISITION_TRANSITIONS: Record<
  RequisitionAction,
  { from: RequisitionStatus; to: RequisitionStatus }
> = {
  cancel: { from: 'PENDING', to: 'CANCELLED' },
  acknowledge: { from: 'PENDING', to: 'ACKNOWLEDGED' },
  prepare: { from: 'ACKNOWLEDGED', to: 'PREPARED' },
};

const REJECT_MESSAGES: Record<RequisitionAction, Partial<Record<RequisitionStatus, string>>> = {
  cancel: {
    ACKNOWLEDGED: 'ไม่สามารถยกเลิกได้ เนื่องจากเจ้าหน้าที่พัสดุรับทราบใบเบิกวัสดุนี้แล้ว',
    PREPARED: 'ไม่สามารถยกเลิกได้ เนื่องจากเจ้าหน้าที่พัสดุรับทราบใบเบิกวัสดุนี้แล้ว',
    CANCELLED: 'ใบเบิกวัสดุนี้ถูกยกเลิกไปแล้ว',
  },
  acknowledge: {
    ACKNOWLEDGED: 'ใบเบิกวัสดุนี้ได้รับการรับทราบไปแล้ว',
    PREPARED: 'ใบเบิกวัสดุนี้ได้รับการรับทราบและจัดเตรียมเสร็จสิ้นไปแล้ว',
    CANCELLED: 'ไม่สามารถรับทราบได้ เนื่องจากผู้เบิกยกเลิกใบเบิกวัสดุนี้แล้ว',
  },
  prepare: {
    PENDING: 'ต้องรับทราบใบเบิกวัสดุก่อน จึงจะกดจัดเตรียมเสร็จสิ้นได้',
    PREPARED: 'ใบเบิกวัสดุนี้จัดเตรียมเสร็จสิ้นไปแล้ว',
    CANCELLED: 'ไม่สามารถจัดเตรียมได้ เนื่องจากใบเบิกวัสดุนี้ถูกยกเลิกแล้ว',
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
    REJECT_MESSAGES[action][current] ?? 'สถานะปัจจุบันของใบเบิกวัสดุไม่สามารถทำรายการนี้ได้',
  );
}
