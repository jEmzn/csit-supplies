import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/errors/app.exception';
import { Page } from '../common/http/pagination';
import { toBangkokIso, toBangkokIsoOrNull } from '../common/time/bangkok';
import { NotificationMessages } from '../notifications/notification-messages';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreatePurchaseRequestInput,
  ListPurchaseRequestsQuery,
  UpdatePurchaseRequestStatusInput,
} from './purchase-request.schemas';

const include = {
  requester: { select: { id: true, name: true } },
  startedBy: { select: { id: true, name: true } },
  completedBy: { select: { id: true, name: true } },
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
    status: p.status,
    createdAt: toBangkokIso(p.createdAt),
    startedAt: toBangkokIsoOrNull(p.startedAt),
    startedBy: p.startedBy,
    completedAt: toBangkokIsoOrNull(p.completedAt),
    completedBy: p.completedBy,
  };
}
export type PurchaseRequestDto = ReturnType<typeof toPurchaseRequestDto>;

@Injectable()
export class PurchaseRequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** BR-10: materialId (fills name/unit from the material) or materialName; BR-8: status PENDING. */
  async create(user: AuthUser, input: CreatePurchaseRequestInput): Promise<PurchaseRequestDto> {
    const created = await this.prisma.$transaction(async (tx) => {
      const lines = [input, ...input.additionalItems];
      const materialIds = lines.flatMap((line) =>
        line.materialId == null ? [] : [line.materialId],
      );
      const materials = materialIds.length
        ? await tx.material.findMany({
            where: { id: { in: materialIds } },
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
      const pr = await tx.purchaseRequest.create({
        data: {
          requesterId: user.id,
          ...primary,
          additionalItems: { create: additional },
          reason: input.reason,
          neededDate: input.neededDate,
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
    });
    return toPurchaseRequestDto(created);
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
    const where = query.status ? { status: query.status } : {};
    // SQLite compares the enum strings in descending order: PENDING, IN_PROGRESS, DONE.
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
  async getForUser(user: AuthUser, id: number): Promise<PurchaseRequestDto> {
    const pr = await this.prisma.purchaseRequest.findUnique({ where: { id }, include });
    if (!pr || (user.role === 'REQUESTER' && pr.requesterId !== user.id))
      throw AppException.notFound();
    return toPurchaseRequestDto(pr);
  }

  /** PATCH /purchase-requests/{id}/status — PENDING -> IN_PROGRESS -> DONE. */
  async updateStatus(user: AuthUser, id: number, status: UpdatePurchaseRequestStatusInput['status']): Promise<PurchaseRequestDto> {
    const starting = status === 'IN_PROGRESS';
    const updated = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const res = await tx.purchaseRequest.updateMany({
        where: { id, status: starting ? 'PENDING' : 'IN_PROGRESS' },
        data: starting
          ? { status, startedAt: now, startedById: user.id }
          : { status, completedAt: now, completedById: user.id },
      });
      if (res.count === 0) {
        const current = await tx.purchaseRequest.findUnique({ where: { id }, select: { status: true } });
        if (!current) throw AppException.notFound();
        if (current.status === 'DONE') {
          throw AppException.invalidTransition('คำขอจัดซื้อนี้ดำเนินการเสร็จสิ้นแล้ว');
        }
        throw AppException.invalidTransition(starting
          ? 'คำขอจัดซื้อนี้เริ่มดำเนินการแล้ว'
          : 'กรุณาเริ่มดำเนินการก่อนบันทึกว่าดำเนินการเสร็จสิ้น');
      }
      const request = await tx.purchaseRequest.findUniqueOrThrow({ where: { id }, include });
      if (!starting) {
        await this.notifications.notifyUser(tx, request.requesterId, {
          type: 'PURCHASE_REQUEST_DONE',
          refType: 'PURCHASE_REQUEST',
          refId: id,
          message: NotificationMessages.purchaseRequestDone(request, request.additionalItems.length),
        });
      }
      return request;
    });
    return toPurchaseRequestDto(updated);
  }
}
