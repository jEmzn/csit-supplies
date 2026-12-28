import { Injectable } from '@nestjs/common';
import type { RequisitionStatus, RequisitionType } from '@prisma/client';
import { AppException, FieldError, InsufficientItem } from '../common/errors/app.exception';
import { paginate, Page } from '../common/http/pagination';
import { bangkokMonthRange } from '../common/time/bangkok';
import type { AuthUser } from '../auth/auth.types';
import { NotificationMessages } from '../notifications/notification-messages';
import { NotificationsService } from '../notifications/notifications.service';
import { normalDeliveryMinutes, PICKUP_OFFER_WAIT_MINUTES } from '../config/delivery.config';
import { onlineCouriersWhere } from '../deliveries/courier-availability.service';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { StockService } from '../stock/stock.service';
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

const OFFICER_DELIVERY_STATUSES: Record<NonNullable<ListRequisitionsQuery['deliveryStatus']>, RequisitionStatus[]> = {
  ALL: PREPARED_OR_LATER,
  WAITING: ['PREPARED', 'ASSIGNED'],
  OUT_FOR_DELIVERY: ['OUT_FOR_DELIVERY'],
  DELIVERED: ['DELIVERED'],
};

@Injectable()
export class RequisitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly notifications: NotificationsService,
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
        const deliveryRoom = input.fulfillmentMethod === 'DELIVERY' && deliveryRoomId != null
          ? await tx.room.findUnique({ where: { id: deliveryRoomId } })
          : null;
        if (input.fulfillmentMethod === 'DELIVERY' && deliveryRoomId != null && !deliveryRoom) {
          details.push({ field: 'delivery.roomId', message: 'ไม่พบห้องที่เลือก' });
        }
        if (details.length > 0) throw AppException.validation(details);

        const location = resolveLocation(input);
        const durationMinutes = input.delivery?.schedule === 'NORMAL' && deliveryRoom
          ? normalDeliveryMinutes(deliveryRoom.name)
          : null;
        const delivery = resolveDelivery(input.fulfillmentMethod, input.delivery, durationMinutes);
        if (delivery.fulfillmentMethod === 'DELIVERY' && input.delivery?.schedule === 'NORMAL') {
          const courier = await tx.user.findFirst({ where: onlineCouriersWhere(), select: { id: true } });
          if (!courier) throw AppException.invalidTransition('ขณะนี้ไม่มีผู้จัดส่งออนไลน์');
        }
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
   * status=PREPARED also matches ASSIGNED / OUT_FOR_DELIVERY / DELIVERED.
   */
  async listAll(query: ListRequisitionsQuery): Promise<Page<RequisitionSummaryDto & { deliveryLocation?: string }>> {
    let requestedAt: { gte: Date; lt: Date } | undefined;
    if (query.month) {
      const [y, m] = query.month.split('-').map(Number);
      const range = bangkokMonthRange(y, m);
      requestedAt = { gte: range.start, lt: range.end };
    }
    const deliveryStatuses = query.deliveryStatus && OFFICER_DELIVERY_STATUSES[query.deliveryStatus];
    const rows = await this.prisma.requisition.findMany({
      where: {
        ...(requestedAt ? { requestedAt } : {}),
        // "จัดเตรียมเสร็จสิ้น" = the officer's part is done, so it keeps the delivery stages too
        ...(query.status === 'PREPARED'
          ? { status: { in: PREPARED_OR_LATER } }
          : query.status
            ? { status: query.status }
            : {}),
        ...(deliveryStatuses ? {
          fulfillmentMethod: 'DELIVERY',
          AND: { status: { in: deliveryStatuses } },
        } : {}),
      },
      include: { ...requisitionSummaryInclude, deliveryRoom: { select: { name: true } } },
    });

    const contains = (haystack: string, needle?: string) =>
      !needle || haystack.toLocaleLowerCase().includes(needle.toLocaleLowerCase());
    const filtered = rows.filter(
      (r) =>
        contains(r.requester.name, query.requester) &&
        contains(query.deliveryStatus ? displayDeliveryLocation(r) : displayLocation(r), query.location) &&
        contains(r.number, query.number),
    );
    filtered.sort((a, b) => {
      const pa = a.status === 'PENDING' ? 0 : 1;
      const pb = b.status === 'PENDING' ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return b.requestedAt.getTime() - a.requestedAt.getTime() || b.id - a.id;
    });
    const page = paginate(filtered, query.page, query.pageSize);
    return {
      ...page,
      items: page.items.map((row) => ({
        ...toRequisitionSummaryDto(row),
        ...(query.deliveryStatus ? { deliveryLocation: displayDeliveryLocation(row) } : {}),
      })),
    };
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

  async listPickupOffers(requesterId: number): Promise<{ id: number; number: string }[]> {
    return this.prisma.requisition.findMany({
      where: {
        requesterId,
        fulfillmentMethod: 'DELIVERY',
        status: 'PREPARED',
        courierId: null,
        pickupOfferDismissedAt: null,
        preparedAt: { lte: new Date(Date.now() - PICKUP_OFFER_WAIT_MINUTES * 60_000) },
      },
      select: { id: true, number: true },
      orderBy: [{ preparedAt: 'asc' }, { id: 'asc' }],
    });
  }

  async dismissPickupOffer(requesterId: number, id: number): Promise<void> {
    const r = await this.prisma.requisition.findFirst({
      where: { id, requesterId },
      select: { id: true },
    });
    if (!r) throw AppException.notFound();
    await this.prisma.requisition.updateMany({
      where: { id, requesterId, fulfillmentMethod: 'DELIVERY', status: 'PREPARED', courierId: null, pickupOfferDismissedAt: null },
      data: { pickupOfferDismissedAt: new Date() },
    });
  }

  async switchToPickup(requesterId: number, id: number): Promise<RequisitionDto> {
    const updated = await this.prisma.requisition.updateMany({
      where: { id, requesterId, fulfillmentMethod: 'DELIVERY', status: 'PREPARED', courierId: null },
      data: PICKUP_DELIVERY,
    });
    if (updated.count === 1) return this.getById(id);

    const current = await this.prisma.requisition.findFirst({ where: { id, requesterId }, include: requisitionInclude });
    if (!current) throw AppException.notFound();
    if (current.fulfillmentMethod === 'PICKUP' && current.status === 'PREPARED') return toRequisitionDto(current);
    throw AppException.invalidTransition('เปลี่ยนเป็นมารับเองไม่ได้ เนื่องจากสถานะใบเบิกเปลี่ยนไปแล้ว');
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
    await this.stock.runExclusive(() => this.prisma.$transaction(async (tx) => {
      const r = await tx.requisition.findUnique({
        where: { id },
        include: { items: { include: { material: { select: { name: true } } } } },
      });
      if (!r) throw AppException.notFound();
      assertTransition(r.status, 'acknowledge');

      const errors = validateAcknowledgeItems(
        r.items.map((item) => ({
          materialId: item.materialId,
          requestedQty: item.requestedQty,
          materialName: item.material.name,
        })),
        input.items,
      );
      if (errors.length > 0) throw AppException.validation(errors);
      const stock = await this.stock.getStockSummary(input.items.map((item) => item.materialId), tx);
      const names = new Map(r.items.map((item) => [item.materialId, item.material.name]));
      let stateBudgetUsed = 0;
      let revenueUsed = 0;
      const issues = input.items.map((item, index) => {
        const stateBudgetIssuedQty = item.stateBudgetQty ?? (input.fundSource === 'STATE_BUDGET' ? item.issuedQty : 0);
        const revenueQty = item.issuedQty - stateBudgetIssuedQty;
        const balances = stock.get(item.materialId)!.fundBalances;
        const path = `items[${index}].stateBudgetQty`;
        const name = names.get(item.materialId);
        if (revenueQty < 0) errors.push({ field: path, message: `${name} ระบุจำนวนตามแหล่งเงินเกินยอดจ่าย` });
        else if ((stateBudgetIssuedQty > 0 && stateBudgetIssuedQty > balances.STATE_BUDGET)
          || (revenueQty > 0 && revenueQty > balances.REVENUE)) {
          errors.push({
            field: path,
            message: `${name} มียอดไม่พอในแหล่งเงินที่เลือก (งบประมาณแผ่นดิน ${balances.STATE_BUDGET} / เงินรายได้ ${balances.REVENUE})`,
          });
        }
        stateBudgetUsed += stateBudgetIssuedQty;
        revenueUsed += revenueQty;
        return { materialId: item.materialId, issuedQty: item.issuedQty, stateBudgetIssuedQty };
      });
      if (errors.length) throw AppException.validation(errors);
      const fundSource = stateBudgetUsed && revenueUsed ? null
        : stateBudgetUsed ? 'STATE_BUDGET' : revenueUsed ? 'REVENUE' : input.fundSource ?? null;
      await transitionRequisition(tx, id, 'acknowledge', {
        acknowledgedAt: new Date(),
        acknowledgedById: user.id,
        fundSource,
      });
      for (const item of issues) {
        await tx.requisitionItem.update({
          where: { requisitionId_materialId: { requisitionId: id, materialId: item.materialId } },
          data: { issuedQty: item.issuedQty, stateBudgetIssuedQty: item.stateBudgetIssuedQty },
        });
      }
      await this.notifications.notifyUser(tx, r.requesterId, {
        type: 'REQUISITION_ACKNOWLEDGED',
        refType: 'REQUISITION',
        refId: id,
        message: NotificationMessages.requisitionAcknowledged(r.number),
      });
    }));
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
            r.deliveryDate,
          ),
        });
      }
    });
    return this.getById(id);
  }
}
