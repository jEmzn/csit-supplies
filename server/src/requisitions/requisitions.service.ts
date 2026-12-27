import { Injectable } from '@nestjs/common';
import type { RequisitionType } from '@prisma/client';
import { AppException, FieldError, InsufficientItem } from '../common/errors/app.exception';
import { paginate, Page } from '../common/http/pagination';
import { bangkokMonthRange } from '../common/time/bangkok';
import type { AuthUser } from '../auth/auth.types';
import { NotificationMessages } from '../notifications/notification-messages';
import { NotificationsService } from '../notifications/notifications.service';
import { PointsService } from '../points/points.service';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { StockService } from '../stock/stock.service';
import { SupplyReviewsService } from '../supply-reviews/supply-reviews.service';
import { nextRequisitionNumber, requisitionPrefix } from './requisition-number';
import { assertTransition, PREPARED_OR_LATER } from './requisition-status';
import { transitionRequisition } from './requisition-transition';
import {
  RequisitionDto,
  requisitionInclude,
  requisitionSummaryInclude,
  RequisitionSummaryDto,
  toRequisitionDto,
  toRequisitionSummaryDto,
} from './requisition.mapper';
import {
  displayDeliveryLocation,
  displayLocation,
  PICKUP_DELIVERY,
  resolveDelivery,
  ResolvedDelivery,
  resolveLocation,
  ResolvedLocation,
  validateAcknowledgeItems,
} from './requisition.rules';
import type {
  AcknowledgeInput,
  CreateRequisitionInput,
  ListRequisitionsQuery,
  UpdateRequisitionLocationInput,
} from './requisition.schemas';

@Injectable()
export class RequisitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly notifications: NotificationsService,
    private readonly supplyReviews: SupplyReviewsService,
    private readonly points: PointsService,
  ) {}

  // ---------------------------------------------------------------- create (F1)

  /**
   * POST /requisitions. Validation order per 03-api-contract:
   * 1. shape (zod pipe) + materials/room exist -> 400
   * 2. BR-3 location rules -> 400
   * 3. inside one transaction: re-check `available` (BR-6) -> 409 listing every short item
   * 4. number REQ-YYYYMM-NNNN (BR-7), status PENDING (BR-8), notify all officers, commit
   */
  async create(
    user: AuthUser,
    input: CreateRequisitionInput,
    signatureImage: Uint8Array<ArrayBuffer>,
  ): Promise<RequisitionDto> {
    const materialIds = input.items.map((i) => i.materialId);
    const id = await this.stock.runExclusive(() =>
      this.prisma.$transaction(async (tx) => {
        const materials = await tx.material.findMany({
          where: { id: { in: materialIds }, archivedAt: null },
        });
        const materialById = new Map(materials.map((m) => [m.id, m]));
        const details: FieldError[] = [];
        input.items.forEach((item, index) => {
          if (!materialById.has(item.materialId)) {
            details.push({ field: `items[${index}].materialId`, message: 'ไม่พบวัสดุนี้ในระบบ' });
          }
        });
        if (input.type === 'ROOM_ACTIVITY' && input.roomId !== undefined && input.roomId !== null) {
          const room = await tx.room.findUnique({ where: { id: input.roomId } });
          if (!room) details.push({ field: 'roomId', message: 'ไม่พบสถานที่ที่เลือก' });
        }
        const deliveryRoomId = input.delivery?.roomId;
        if (input.fulfillmentMethod === 'DELIVERY' && deliveryRoomId != null) {
          const room = await tx.room.findUnique({ where: { id: deliveryRoomId } });
          if (!room) details.push({ field: 'delivery.roomId', message: 'ไม่พบห้องที่เลือก' });
        }
        if (details.length > 0) throw AppException.validation(details);

        const location = resolveLocation(input);
        const delivery = resolveDelivery(input.fulfillmentMethod, input.delivery);
        const stock = await this.stock.getStockSummary(materialIds, tx);
        const insufficient: InsufficientItem[] = input.items
          .filter((item) => item.requestedQty > stock.get(item.materialId)!.available)
          .map((item) => ({
            materialId: item.materialId,
            materialName: materialById.get(item.materialId)!.name,
            requestedQty: item.requestedQty,
            available: Math.max(0, stock.get(item.materialId)!.available),
          }));
        if (insufficient.length > 0) throw AppException.insufficientAvailable(insufficient);

        const created = await this.createInTx(tx, {
          requester: user,
          type: input.type,
          location,
          delivery,
          purpose: input.purpose,
          signatureImage,
          items: input.items.map((i) => ({
            materialId: i.materialId,
            requestedQty: i.requestedQty,
            materialName: materialById.get(i.materialId)!.name,
            unit: materialById.get(i.materialId)!.unit,
          })),
        });
        return created.id;
      }),
    );
    return this.getById(id);
  }

  /**
   * Insert a PENDING requisition and notify all officers. Caller must already be inside
   * `stock.runExclusive` + a transaction and must have checked `available` (BR-6).
   * Shared by POST /requisitions and the requisition created when a purchase request is DONE.
   */
  async createInTx(
    tx: Tx,
    data: {
      requester: { id: number; name: string };
      type: RequisitionType;
      location: ResolvedLocation;
      /** Defaults to PICKUP (e.g. the requisition created from a purchase request). */
      delivery?: ResolvedDelivery;
      purpose: string | null;
      signatureImage?: Uint8Array<ArrayBuffer>;
      items: { materialId: number; requestedQty: number; materialName: string; unit: string }[];
    },
  ): Promise<{ id: number; number: string }> {
    const requestedAt = new Date();
    const last = await tx.requisition.findFirst({
      where: { number: { startsWith: requisitionPrefix(requestedAt) } },
      orderBy: { number: 'desc' },
      select: { number: true },
    });
    const number = nextRequisitionNumber(requestedAt, last?.number ?? null);

    const created = await tx.requisition.create({
      data: {
        number,
        requesterId: data.requester.id,
        type: data.type,
        ...data.location,
        ...(data.delivery ?? PICKUP_DELIVERY),
        purpose: data.purpose,
        requesterSignature: data.signatureImage
          ? { create: { image: data.signatureImage } }
          : undefined,
        status: 'PENDING',
        requestedAt,
        pointsEligible: true, // BR-P4: created after the points system went live
        items: {
          create: data.items.map((i) => ({
            materialId: i.materialId,
            requestedQty: i.requestedQty,
          })),
        },
      },
      select: { id: true },
    });

    await this.notifications.notifyOfficers(tx, {
      type: 'NEW_REQUISITION',
      refType: 'REQUISITION',
      refId: created.id,
      message: NotificationMessages.newRequisition(
        number,
        data.requester.name,
        data.items.map((i) => ({
          materialName: i.materialName,
          quantity: i.requestedQty,
          unit: i.unit,
        })),
      ),
    });
    return { id: created.id, number };
  }

  // ---------------------------------------------------------------- queries

  /** GET /requisitions/mine — newest first. */
  async listMine(
    userId: number,
    page: number,
    pageSize: number,
  ): Promise<Page<RequisitionSummaryDto>> {
    const where = { requesterId: userId };
    const [rows, total] = await Promise.all([
      this.prisma.requisition.findMany({
        where,
        include: requisitionSummaryInclude,
        orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.requisition.count({ where }),
    ]);
    return { items: rows.map(toRequisitionSummaryDto), total, page, pageSize };
  }

  /**
   * GET /requisitions (officer) — filters AND-ed; PENDING first, then requestedAt newest first.
   * status=PREPARED also matches ASSIGNED / OUT_FOR_DELIVERY / DELIVERED / RECEIVED.
   * awaitingReceipt=true keeps only prepared pickups that are not RECEIVED yet (BR-R2).
   */
  async listAll(query: ListRequisitionsQuery): Promise<Page<RequisitionSummaryDto>> {
    let requestedAt: { gte: Date; lt: Date } | undefined;
    if (query.month) {
      const [y, m] = query.month.split('-').map(Number);
      const range = bangkokMonthRange(y, m);
      requestedAt = { gte: range.start, lt: range.end };
    }
    const rows = await this.prisma.requisition.findMany({
      where: {
        ...(requestedAt ? { requestedAt } : {}),
        // "จัดเตรียมเสร็จสิ้น" = the officer's part is done, so it keeps the later stages too
        ...(query.status === 'PREPARED'
          ? { status: { in: PREPARED_OR_LATER } }
          : query.status
            ? { status: query.status }
            : {}),
        ...(query.awaitingReceipt
          ? { AND: { status: 'PREPARED' as const, fulfillmentMethod: 'PICKUP' as const } }
          : {}),
      },
      include: requisitionSummaryInclude,
    });

    const contains = (haystack: string, needle?: string) =>
      !needle || haystack.toLocaleLowerCase().includes(needle.toLocaleLowerCase());
    const filtered = rows.filter(
      (r) =>
        contains(r.requester.name, query.requester) &&
        contains(displayLocation(r), query.location) &&
        contains(r.number, query.number),
    );
    filtered.sort((a, b) => {
      const pa = a.status === 'PENDING' ? 0 : 1;
      const pb = b.status === 'PENDING' ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return b.requestedAt.getTime() - a.requestedAt.getTime() || b.id - a.id;
    });
    const page = paginate(filtered, query.page, query.pageSize);
    return { ...page, items: page.items.map(toRequisitionSummaryDto) };
  }

  /** GET /requisitions/{id} — officer: any; requester: own only, otherwise 404 (BR-9). */
  async getForUser(user: AuthUser, id: number): Promise<RequisitionDto> {
    const r = await this.prisma.requisition.findUnique({
      where: { id },
      include: requisitionInclude,
    });
    if (!r || (user.role === 'REQUESTER' && r.requesterId !== user.id))
      throw AppException.notFound();
    return toRequisitionDto(r);
  }

  async updateLocation(id: number, input: UpdateRequisitionLocationInput): Promise<RequisitionDto> {
    return this.prisma.$transaction(async (tx) => {
      const requisition = await tx.requisition.findUnique({
        where: { id },
        select: { type: true },
      });
      if (!requisition) throw AppException.notFound();
      // OFFICIAL requisitions have no usage location (the official task is no longer asked for)
      if (requisition.type === 'OFFICIAL')
        throw AppException.field('type', 'ใบเบิกวัสดุประเภทเพื่อใช้ในงานราชการไม่มีสถานที่ใช้งานให้แก้ไข');

      const location = resolveLocation({ ...input, type: requisition.type });
      if (location.roomId !== null) {
        const place = await tx.room.findUnique({
          where: { id: location.roomId },
          select: { id: true },
        });
        if (!place) throw AppException.field('roomId', 'ไม่พบสถานที่ที่เลือก');
      }
      const updated = await tx.requisition.update({
        where: { id },
        data: location,
        include: requisitionInclude,
      });
      return toRequisitionDto(updated);
    });
  }

  private async getById(id: number): Promise<RequisitionDto> {
    const r = await this.prisma.requisition.findUniqueOrThrow({
      where: { id },
      include: requisitionInclude,
    });
    return toRequisitionDto(r);
  }

  // ---------------------------------------------------------------- status changes

  /** POST /requisitions/{id}/cancel — owner only (others 404), PENDING only (BR-12). */
  async cancel(user: AuthUser, id: number): Promise<RequisitionDto> {
    const r = await this.prisma.requisition.findUnique({ where: { id } });
    if (!r || r.requesterId !== user.id) throw AppException.notFound();
    assertTransition(r.status, 'cancel');

    await this.prisma.$transaction(async (tx) => {
      await transitionRequisition(tx, id, 'cancel', { cancelledAt: new Date() });
      await this.notifications.notifyOfficers(tx, {
        type: 'REQUISITION_CANCELLED',
        refType: 'REQUISITION',
        refId: id,
        message: NotificationMessages.requisitionCancelled(user.name, r.number),
      });
    });
    return this.getById(id);
  }

  /** POST /requisitions/{id}/acknowledge — officer, PENDING only; records issuedQty (BR-11). */
  async acknowledge(user: AuthUser, id: number, input: AcknowledgeInput): Promise<RequisitionDto> {
    const r = await this.prisma.requisition.findUnique({
      where: { id },
      include: { items: { include: { material: { select: { name: true } } } } },
    });
    if (!r) throw AppException.notFound();
    assertTransition(r.status, 'acknowledge');

    const errors = validateAcknowledgeItems(
      r.items.map((i) => ({
        materialId: i.materialId,
        requestedQty: i.requestedQty,
        materialName: i.material.name,
      })),
      input.items,
    );
    if (errors.length > 0) throw AppException.validation(errors);

    await this.prisma.$transaction(async (tx) => {
      await transitionRequisition(tx, id, 'acknowledge', {
        acknowledgedAt: new Date(),
        acknowledgedById: user.id,
        fundSource: input.fundSource,
      });
      for (const item of input.items) {
        await tx.requisitionItem.update({
          where: { requisitionId_materialId: { requisitionId: id, materialId: item.materialId } },
          data: { issuedQty: item.issuedQty },
        });
      }
      await this.notifications.notifyUser(tx, r.requesterId, {
        type: 'REQUISITION_ACKNOWLEDGED',
        refType: 'REQUISITION',
        refId: id,
        message: NotificationMessages.requisitionAcknowledged(r.number),
      });
    });
    return this.getById(id);
  }

  /**
   * POST /requisitions/{id}/prepare — officer, ACKNOWLEDGED only, stock untouched (BR-13).
   * DELIVERY: the requisition enters the delivery queue and every courier is notified (UC-10).
   */
  async prepare(user: AuthUser, id: number): Promise<RequisitionDto> {
    const r = await this.prisma.requisition.findUnique({
      where: { id },
      include: { deliveryRoom: { select: { name: true } } },
    });
    if (!r) throw AppException.notFound();
    assertTransition(r.status, 'prepare');
    const isDelivery = r.fulfillmentMethod === 'DELIVERY';

    await this.prisma.$transaction(async (tx) => {
      await transitionRequisition(tx, id, 'prepare', {
        preparedAt: new Date(),
        preparedById: user.id,
      });
      await this.notifications.notifyUser(tx, r.requesterId, {
        type: 'REQUISITION_PREPARED',
        refType: 'REQUISITION',
        refId: id,
        message: isDelivery
          ? NotificationMessages.requisitionPreparedForDelivery(r.number)
          : NotificationMessages.requisitionPrepared(r.number),
      });
      if (isDelivery) {
        await this.notifications.notifyCouriers(tx, {
          type: 'NEW_DELIVERY_JOB',
          refType: 'REQUISITION',
          refId: id,
          message: NotificationMessages.newDeliveryJob(
            r.number,
            displayDeliveryLocation(r),
            r.deliveryDate!,
          ),
        });
      }
    });
    return this.getById(id);
  }
  /**
   * POST /requisitions/{id}/confirm-receipt — PICKUP + PREPARED; officer: any, requester: own only.
   * The second confirmation moves the requisition to RECEIVED (BR-R1). Stock is untouched.
   *
   * The first statement is a conditional write, so SQLite serialises simultaneous confirmations:
   * whoever commits second sees the other side and does the single RECEIVED transition.
   */
  async confirmReceipt(user: AuthUser, id: number): Promise<RequisitionDto> {
    const byOfficer = user.role === 'OFFICER';
    const r = await this.prisma.requisition.findUnique({ where: { id } });
    if (!r || (!byOfficer && r.requesterId !== user.id)) throw AppException.notFound();
    if (r.fulfillmentMethod !== 'PICKUP') {
      throw AppException.invalidTransition(
        'ใบเบิกวัสดุนี้ให้จัดส่ง ผู้จัดส่งเป็นผู้ยืนยันการส่งมอบ จึงไม่ต้องยืนยันการรับ',
      );
    }
    assertTransition(r.status, 'receive');

    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const claimed = await tx.requisition.updateMany({
        where: {
          id,
          status: 'PREPARED',
          ...(byOfficer ? { officerConfirmedAt: null } : { requesterConfirmedAt: null }),
        },
        data: byOfficer
          ? { officerConfirmedAt: now, officerConfirmedById: user.id }
          : { requesterConfirmedAt: now },
      });
      const current = await tx.requisition.findUniqueOrThrow({ where: { id } });
      if (claimed.count === 0) {
        assertTransition(current.status, 'receive');
        throw AppException.invalidTransition(
          byOfficer
            ? 'เจ้าหน้าที่พัสดุยืนยันการรับของใบเบิกนี้ไปแล้ว รอผู้เบิกยืนยัน'
            : 'คุณยืนยันการรับวัสดุของใบเบิกนี้ไปแล้ว รอเจ้าหน้าที่พัสดุยืนยัน',
        );
      }

      if (current.officerConfirmedAt && current.requesterConfirmedAt) {
        await transitionRequisition(tx, id, 'receive', { receivedAt: now });
        await this.points.awardPickupInTx(tx, id, now);
        await this.supplyReviews.remindInTx(tx, id);
      } else if (byOfficer) {
        await this.notifications.notifyUser(tx, r.requesterId, {
          type: 'RECEIPT_CONFIRMED_BY_OFFICER',
          refType: 'REQUISITION',
          refId: id,
          message: NotificationMessages.receiptConfirmedByOfficer(r.number),
        });
      } else {
        await this.notifications.notifyOfficers(tx, {
          type: 'RECEIPT_CONFIRMED_BY_REQUESTER',
          refType: 'REQUISITION',
          refId: id,
          message: NotificationMessages.receiptConfirmedByRequester(r.number, user.name),
        });
      }
    });
    return this.getById(id);
  }
}
