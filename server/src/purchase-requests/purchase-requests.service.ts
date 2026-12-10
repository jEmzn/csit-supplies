import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { AppException, type InsufficientItem } from '../common/errors/app.exception';
import { Page } from '../common/http/pagination';
import { bangkokMonthRange, toBangkokIso, toBangkokIsoOrNull } from '../common/time/bangkok';
import { NotificationMessages } from '../notifications/notification-messages';
import { NotificationsService } from '../notifications/notifications.service';
import { Db, PrismaService, Tx } from '../prisma/prisma.service';
import { displayLocation, resolveLocation } from '../requisitions/requisition.rules';
import { RequisitionsService } from '../requisitions/requisitions.service';
import { StockService } from '../stock/stock.service';
import type {
  CreatePurchaseRequestInput,
  ListPurchaseRequestsQuery,
  UpdatePurchaseRequestStatusInput,
} from './purchase-request.schemas';

const include = {
  requester: { select: { id: true, name: true } },
  startedBy: { select: { id: true, name: true } },
  completedBy: { select: { id: true, name: true } },
  room: { select: { id: true, name: true } },
  requisition: { select: { id: true, number: true, status: true } },
  additionalItems: {
    orderBy: { id: 'asc' },
    select: { materialId: true, materialName: true, spec: true, unit: true, quantity: true },
  },
} satisfies Prisma.PurchaseRequestInclude;
type PurchaseRequestRow = Prisma.PurchaseRequestGetPayload<{ include: typeof include }>;

/** `PurchaseRequest` schema of openapi.yaml. */
export function toPurchaseRequestDto(p: PurchaseRequestRow) {
  return {
    id: p.id,
    requester: p.requester,
    materialId: p.materialId,
    materialName: p.materialName,
    spec: p.spec,
    unit: p.unit,
    quantity: p.quantity,
    items: [
      {
        materialId: p.materialId,
        materialName: p.materialName,
        spec: p.spec,
        unit: p.unit,
        quantity: p.quantity,
      },
      ...p.additionalItems,
    ],
    reason: p.reason,
    neededDate: p.neededDate,
    requisitionType: p.requisitionType,
    room: p.room,
    otherLocation: p.otherLocation,
    officialTask: p.officialTask,
    location: p.requisitionType ? displayLocation(p) : null,
    requisition: p.requisition,
    status: p.status,
    createdAt: toBangkokIso(p.createdAt),
    startedAt: toBangkokIsoOrNull(p.startedAt),
    startedBy: p.startedBy,
    completedAt: toBangkokIsoOrNull(p.completedAt),
    completedBy: p.completedBy,
    cancelledAt: toBangkokIsoOrNull(p.cancelledAt),
  };
}
export type PurchaseRequestDto = ReturnType<typeof toPurchaseRequestDto>;
/** Detail responses also say which catalogue materials are short for DONE (empty = DONE allowed). */
export type PurchaseRequestDetailDto = PurchaseRequestDto & { completionShortages: InsufficientItem[] };

const SHORTAGE_MESSAGE =
  'ยอดที่เบิกได้ของวัสดุบางรายการยังไม่พอกับจำนวนที่ขอ กรุณาบันทึกรับเข้าวัสดุก่อนกดดำเนินการเสร็จสิ้น';

const COVERED_BY_STOCK_SUMMARY =
  'วัสดุบางรายการยังมียอดที่เบิกได้พอกับจำนวนที่ขอ กรุณาส่งใบเบิกแทนการขอจัดซื้อเพิ่ม';

function coveredByStockMessage(available: number, unit: string | null): string {
  return `ยอดที่เบิกได้ยังมี ${available}${unit ? ` ${unit}` : ''} จำนวนที่ขอจัดซื้อเพิ่มต้องมากกว่ายอดที่เบิกได้`;
}

/** Requested quantity per catalogue material: repeated lines are summed (a requisition lists each material once, BR-4). */
function requestedByMaterial(request: PurchaseRequestRow): Map<number, { name: string; qty: number }> {
  const byMaterial = new Map<number, { name: string; qty: number }>();
  for (const line of [request, ...request.additionalItems]) {
    if (line.materialId == null) continue;
    const current = byMaterial.get(line.materialId);
    byMaterial.set(line.materialId, {
      name: line.materialName,
      qty: (current?.qty ?? 0) + line.quantity,
    });
  }
  return byMaterial;
}

@Injectable()
export class PurchaseRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly stock: StockService,
    private readonly requisitions: RequisitionsService,
  ) {}

  /**
   * BR-10: materialId (fills name/unit from the material) or materialName; BR-8: status PENDING.
   * requisitionType + location follow the requisition rules (BR-3) because they are copied
   * to the requisition created when the request is DONE.
   */
  async create(user: AuthUser, input: CreatePurchaseRequestInput): Promise<PurchaseRequestDto> {
    if (input.requisitionType === 'ROOM_ACTIVITY' && input.roomId != null) {
      const room = await this.prisma.room.findUnique({ where: { id: input.roomId } });
      if (!room) throw AppException.field('roomId', 'ไม่พบสถานที่ที่เลือก');
    }
    const location = resolveLocation({ ...input, type: input.requisitionType });
    const created = await this.stock.runExclusive(() => this.prisma.$transaction(async (tx) => {
      const lines = [input, ...input.additionalItems];
      const materialIds = lines.flatMap((line) =>
        line.materialId == null ? [] : [line.materialId],
      );
      const materials = materialIds.length
        ? await tx.material.findMany({
            where: { id: { in: materialIds }, archivedAt: null },
            select: { id: true, name: true, unit: true },
          })
        : [];
      const byId = new Map(materials.map((material) => [material.id, material]));
      const [primary, ...additional] = lines.map((line, index) => {
        const material = line.materialId == null ? undefined : byId.get(line.materialId);
        if (line.materialId != null && !material) {
          const field = index === 0 ? 'materialId' : `additionalItems[${index - 1}].materialId`;
          throw AppException.field(field, 'ไม่พบวัสดุนี้ในระบบ');
        }
        return {
          materialId: material?.id ?? null,
          materialName: material?.name ?? line.materialName ?? '',
          spec: line.spec,
          unit: material?.unit ?? line.unit,
          quantity: line.quantity,
        };
      });
      await this.assertNotCoveredByStock([primary, ...additional], tx);
      const pr = await tx.purchaseRequest.create({
        data: {
          requesterId: user.id,
          ...primary,
          additionalItems: { create: additional },
          reason: input.reason,
          neededDate: input.neededDate,
          requisitionType: input.requisitionType,
          ...location,
          status: 'PENDING',
        },
        include,
      });
      await this.notifications.notifyOfficers(tx, {
        type: 'NEW_PURCHASE_REQUEST',
        refType: 'PURCHASE_REQUEST',
        refId: pr.id,
        message: NotificationMessages.newPurchaseRequest(user.name, primary, additional.length),
      });
      return pr;
    }));
    return toPurchaseRequestDto(created);
  }

  /**
   * BR-15: a catalogue material may only be requested when its total requested quantity
   * (repeated lines summed) is more than `available`; otherwise it can be requisitioned now.
   */
  private async assertNotCoveredByStock(
    lines: { materialId: number | null; unit: string | null; quantity: number }[],
    db: Db,
  ): Promise<void> {
    const totals = new Map<number, number>();
    for (const line of lines) {
      if (line.materialId == null) continue;
      totals.set(line.materialId, (totals.get(line.materialId) ?? 0) + line.quantity);
    }
    if (totals.size === 0) return;
    const stock = await this.stock.getStockSummary([...totals.keys()], db);
    const details = lines.flatMap((line, index) => {
      if (line.materialId == null) return [];
      const available = Math.max(0, stock.get(line.materialId)!.available);
      if (totals.get(line.materialId)! > available) return [];
      return [
        {
          field: index === 0 ? 'quantity' : `additionalItems[${index - 1}].quantity`,
          message: coveredByStockMessage(available, line.unit),
        },
      ];
    });
    if (details.length > 0) throw AppException.validation(details, COVERED_BY_STOCK_SUMMARY);
  }

  /** GET /purchase-requests/mine — newest first. */
  async listMine(
    userId: number,
    page: number,
    pageSize: number,
  ): Promise<Page<PurchaseRequestDto>> {
    const where = { requesterId: userId };
    const [rows, total] = await Promise.all([
      this.prisma.purchaseRequest.findMany({
        where,
        include,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.purchaseRequest.count({ where }),
    ]);
    return { items: rows.map(toPurchaseRequestDto), total, page, pageSize };
  }

  /** GET /purchase-requests (officer) — workflow order, newest first within each status. */
  async listAll(query: ListPurchaseRequestsQuery): Promise<Page<PurchaseRequestDto>> {
    const where: Prisma.PurchaseRequestWhereInput = { status: query.status };
    if (query.month) {
      const [year, month] = query.month.split('-').map(Number);
      const range = bangkokMonthRange(year, month);
      where.createdAt = { gte: range.start, lt: range.end };
    }
    if (query.requester) where.requester = { name: { contains: query.requester } };
    if (query.location) {
      where.requisitionType = { not: null };
      where.AND = {
        OR: [
          { room: { name: { contains: query.location } } },
          { roomId: null, otherLocation: { contains: query.location } },
        ],
      };
    }
    if (query.material) {
      const materialName = { contains: query.material };
      where.OR = [{ materialName }, { additionalItems: { some: { materialName } } }];
    }
    // SQLite compares the enum strings in descending order: PENDING, IN_PROGRESS, DONE, CANCELLED.
    const [rows, total] = await Promise.all([
      this.prisma.purchaseRequest.findMany({
        where,
        include,
        orderBy: [{ status: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.purchaseRequest.count({ where }),
    ]);
    return {
      items: rows.map(toPurchaseRequestDto),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** Officer: any; requester: own only, otherwise 404 (BR-9). */
  async getForUser(user: AuthUser, id: number): Promise<PurchaseRequestDetailDto> {
    const pr = await this.prisma.purchaseRequest.findUnique({ where: { id }, include });
    if (!pr || (user.role === 'REQUESTER' && pr.requesterId !== user.id))
      throw AppException.notFound();
    return this.toDetailDto(pr);
  }

  private async toDetailDto(pr: PurchaseRequestRow, db: Db = this.prisma): Promise<PurchaseRequestDetailDto> {
    const completionShortages = pr.status === 'IN_PROGRESS' ? await this.shortages(pr, db) : [];
    return { ...toPurchaseRequestDto(pr), completionShortages };
  }

  /**
   * Catalogue materials whose `available` is below the requested quantity. DONE creates a
   * requisition that reserves these quantities, so it is refused while any is short (BR-6).
   * The officer records the receipts (any quantity, possibly more than requested) beforehand.
   * Requests without requisitionType (made before auto-requisition) create no requisition: never short.
   */
  private async shortages(request: PurchaseRequestRow, db: Db): Promise<InsufficientItem[]> {
    if (!request.requisitionType) return [];
    const requested = requestedByMaterial(request);
    if (requested.size === 0) return [];
    const stock = await this.stock.getStockSummary([...requested.keys()], db);
    return [...requested]
      .filter(([materialId, line]) => line.qty > stock.get(materialId)!.available)
      .map(([materialId, line]) => ({
        materialId,
        materialName: line.name,
        requestedQty: line.qty,
        available: Math.max(0, stock.get(materialId)!.available),
      }));
  }

  /**
   * POST /purchase-requests/{id}/cancel — owner only (others 404), PENDING only (BR-16).
   * Nothing is reserved by a purchase request, so cancelling only changes its status.
   */
  async cancel(user: AuthUser, id: number): Promise<PurchaseRequestDetailDto> {
    const res = await this.prisma.purchaseRequest.updateMany({
      where: { id, requesterId: user.id, status: 'PENDING' },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });
    if (res.count === 0) {
      const current = await this.prisma.purchaseRequest.findUnique({
        where: { id },
        select: { status: true, requesterId: true },
      });
      if (!current || current.requesterId !== user.id) throw AppException.notFound();
      throw AppException.invalidTransition(
        current.status === 'CANCELLED'
          ? 'คำขอจัดซื้อเพิ่มนี้ถูกยกเลิกไปแล้ว'
          : 'ไม่สามารถยกเลิกได้ เนื่องจากเจ้าหน้าที่พัสดุเริ่มดำเนินการคำขอนี้แล้ว',
      );
    }
    return this.getForUser(user, id);
  }

  /**
   * PATCH /purchase-requests/{id}/status — PENDING -> IN_PROGRESS -> DONE.
   * DONE needs `available` >= the requested quantity of every catalogue material (409
   * INSUFFICIENT_AVAILABLE otherwise; the officer records receipts first). In the same
   * transaction it creates a PENDING requisition of those materials for the requester (lines
   * outside the catalogue are skipped). It records no stock receipt itself.
   */
  async updateStatus(
    user: AuthUser,
    id: number,
    status: UpdatePurchaseRequestStatusInput['status'],
  ): Promise<PurchaseRequestDetailDto> {
    const starting = status === 'IN_PROGRESS';
    const run = () =>
      this.prisma.$transaction(async (tx) => {
        const now = new Date();
        const res = await tx.purchaseRequest.updateMany({
          where: { id, status: starting ? 'PENDING' : 'IN_PROGRESS' },
          data: starting
            ? { status, startedAt: now, startedById: user.id }
            : { status, completedAt: now, completedById: user.id },
        });
        if (res.count === 0) {
          const current = await tx.purchaseRequest.findUnique({
            where: { id },
            select: { status: true },
          });
          if (!current) throw AppException.notFound();
          if (current.status === 'DONE') {
            throw AppException.invalidTransition('คำขอจัดซื้อเพิ่มนี้ดำเนินการเสร็จสิ้นแล้ว');
          }
          if (current.status === 'CANCELLED') {
            throw AppException.invalidTransition('ไม่สามารถดำเนินการได้ เนื่องจากผู้เบิกยกเลิกคำขอจัดซื้อเพิ่มนี้แล้ว');
          }
          throw AppException.invalidTransition(
            starting ? 'คำขอจัดซื้อเพิ่มนี้เริ่มดำเนินการแล้ว' : 'กรุณาเริ่มดำเนินการก่อนบันทึกว่าดำเนินการเสร็จสิ้น',
          );
        }
        const request = await tx.purchaseRequest.findUniqueOrThrow({ where: { id }, include });
        if (starting) return this.toDetailDto(request, tx);

        const short = await this.shortages(request, tx);
        if (short.length > 0) throw AppException.insufficientAvailable(short, SHORTAGE_MESSAGE);

        await this.notifications.notifyUser(tx, request.requesterId, {
          type: 'PURCHASE_REQUEST_DONE',
          refType: 'PURCHASE_REQUEST',
          refId: id,
          message: NotificationMessages.purchaseRequestDone(
            request,
            request.additionalItems.length,
          ),
        });
        const requisitionId = await this.createRequisition(tx, request);
        const done = requisitionId === null
          ? request
          : await tx.purchaseRequest.update({ where: { id }, data: { requisitionId }, include });
        return this.toDetailDto(done, tx);
      });
    // DONE checks `available` and reserves it in a new requisition: serialise like POST /requisitions (BR-6).
    return starting ? run() : this.stock.runExclusive(run);
  }

  /** Returns the id of the created requisition, or null when none was created. */
  private async createRequisition(tx: Tx, request: PurchaseRequestRow): Promise<number | null> {
    if (!request.requisitionType) return null;
    const requested = requestedByMaterial(request);
    if (requested.size === 0) return null;

    const materials = await tx.material.findMany({
      where: { id: { in: [...requested.keys()] } },
      select: { id: true, name: true, unit: true },
      orderBy: { id: 'asc' },
    });
    const code = `PR-${String(request.id).padStart(4, '0')}`;
    // `available` was checked by the caller inside the same exclusive transaction.
    const requisition = await this.requisitions.createInTx(tx, {
      requester: request.requester,
      type: request.requisitionType,
      location: {
        roomId: request.roomId,
        otherLocation: request.otherLocation,
        officialTask: request.officialTask,
      },
      purpose: `เบิกตามคำขอจัดซื้อเพิ่ม ${code}`,
      items: materials.map((m) => ({
        materialId: m.id,
        requestedQty: requested.get(m.id)!.qty,
        materialName: m.name,
        unit: m.unit,
      })),
    });
    await this.notifications.notifyUser(tx, request.requesterId, {
      type: 'REQUISITION_AUTO_CREATED',
      refType: 'REQUISITION',
      refId: requisition.id,
      message: NotificationMessages.requisitionAutoCreated(requisition.number, code),
    });
    return requisition.id;
  }
}
