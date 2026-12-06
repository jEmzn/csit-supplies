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
} from './purchase-request.schemas';

const include = {
  requester: { select: { id: true, name: true } },
  completedBy: { select: { id: true, name: true } },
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
    reason: p.reason,
    neededDate: p.neededDate,
    status: p.status,
    createdAt: toBangkokIso(p.createdAt),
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
    let materialId: number | null = null;
    let materialName = input.materialName ?? '';
    let unit = input.unit;
    if (input.materialId !== undefined && input.materialId !== null) {
      const material = await this.prisma.material.findUnique({ where: { id: input.materialId } });
      if (!material) throw AppException.field('materialId', 'ไม่พบวัสดุนี้ในระบบ');
      materialId = material.id;
      materialName = material.name;
      unit = material.unit;
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const pr = await tx.purchaseRequest.create({
        data: {
          requesterId: user.id,
          materialId,
          materialName,
          spec: input.spec,
          unit,
          quantity: input.quantity,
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
        message: NotificationMessages.newPurchaseRequest(user.name, {
          materialName,
          quantity: input.quantity,
          unit,
        }),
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

  /** GET /purchase-requests (officer) — PENDING first, then createdAt newest first. */
  async listAll(query: ListPurchaseRequestsQuery): Promise<Page<PurchaseRequestDto>> {
    const where = query.status ? { status: query.status } : {};
    // SQLite stores enums as TEXT: 'PENDING' > 'DONE', so descending status puts PENDING first.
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

  /** PATCH /purchase-requests/{id}/status — PENDING -> DONE only; DONE again -> 409. */
  async markDone(user: AuthUser, id: number): Promise<PurchaseRequestDto> {
    const pr = await this.prisma.purchaseRequest.findUnique({ where: { id } });
    if (!pr) throw AppException.notFound();
    const alreadyDone = () => AppException.invalidTransition('คำขอจัดซื้อนี้ดำเนินการเสร็จสิ้นแล้ว');
    if (pr.status !== 'PENDING') throw alreadyDone();

    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.purchaseRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'DONE', completedAt: new Date(), completedById: user.id },
      });
      if (res.count === 0) throw alreadyDone();
      await this.notifications.notifyUser(tx, pr.requesterId, {
        type: 'PURCHASE_REQUEST_DONE',
        refType: 'PURCHASE_REQUEST',
        refId: id,
        message: NotificationMessages.purchaseRequestDone({
          materialName: pr.materialName,
          quantity: pr.quantity,
          unit: pr.unit,
        }),
      });
      return tx.purchaseRequest.findUniqueOrThrow({ where: { id }, include });
    });
    return toPurchaseRequestDto(updated);
  }
}
