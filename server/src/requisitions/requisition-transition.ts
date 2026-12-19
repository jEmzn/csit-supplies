import type { Prisma } from '@prisma/client';
import { AppException } from '../common/errors/app.exception';
import type { Tx } from '../prisma/prisma.service';
import { assertTransition, REQUISITION_TRANSITIONS, RequisitionAction } from './requisition-status';

/**
 * Conditional status update (`WHERE id AND status = from [AND extra]`) so two simultaneous clicks
 * cannot both succeed; the loser gets 409 based on the status that won.
 * `extra` narrows the row further (e.g. the courier who owns the job); when it fails while the
 * status still matches, the caller's `notOwned` error is thrown.
 */
export async function transitionRequisition(
  tx: Tx,
  id: number,
  action: RequisitionAction,
  data: Prisma.RequisitionUncheckedUpdateManyInput,
  extra: Prisma.RequisitionWhereInput = {},
): Promise<void> {
  const { from, to } = REQUISITION_TRANSITIONS[action];
  const res = await tx.requisition.updateMany({
    where: { ...extra, id, status: from },
    data: { ...data, status: to },
  });
  if (res.count === 0) {
    const current = await tx.requisition.findUnique({ where: { id }, select: { status: true } });
    if (!current) throw AppException.notFound();
    assertTransition(current.status, action);
    throw AppException.invalidTransition('สถานะใบเบิกเปลี่ยนไปแล้ว กรุณาโหลดข้อมูลใหม่');
  }
}
