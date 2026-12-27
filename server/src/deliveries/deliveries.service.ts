import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import sharp from 'sharp';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/errors/app.exception';
import { Page } from '../common/http/pagination';
import { bangkokDateString } from '../common/time/bangkok';
import { NotificationMessages } from '../notifications/notification-messages';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { assertTransition } from '../requisitions/requisition-status';
import { transitionRequisition } from '../requisitions/requisition-transition';
import {
  RequisitionDto,
  requisitionInclude,
  toRequisitionDto,
} from '../requisitions/requisition.mapper';
import { SupplyReviewsService } from '../supply-reviews/supply-reviews.service';
import { CourierAvailabilityService } from './courier-availability.service';
import { deliveryJobInclude, DeliveryJobDto, toDeliveryJobDto } from './delivery.mapper';
import {
  assertDeliveryDateReached,
  compareDeliveryJobs,
  validateDeliveryEvidence,
} from './delivery.rules';
import type { DeliverInput, ListDeliveriesQuery } from './delivery.schemas';

const PHOTO_MIME = 'image/webp';

/** Re-encode an evidence photo (also drops EXIF / GPS metadata); unreadable files -> 400. */
async function normalizePhoto(buffer: Buffer): Promise<Uint8Array<ArrayBuffer>> {
  try {
    const image = sharp(buffer, { failOn: 'error', limitInputPixels: 40_000_000 });
    const { format, pages } = await image.metadata();
    if ((format === 'jpeg' || format === 'png' || format === 'webp') && (pages ?? 1) === 1) {
      const content = await image
        .rotate()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
      return Uint8Array.from(content);
    }
  } catch {
    // Invalid or unreadable files use the same field error.
  }
  throw AppException.field('photos', 'กรุณาเลือกรูป PNG, JPEG หรือ WebP ที่เปิดได้');
}

/** UC-10 จัดการงานจัดส่งวัสดุ (courier side). */
@Injectable()
export class DeliveriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly availability: CourierAvailabilityService,
    private readonly supplyReviews: SupplyReviewsService,
  ) {}

  // ---------------------------------------------------------------- queries

  /** GET /deliveries?scope=queue|mine|history */
  async list(user: AuthUser, query: ListDeliveriesQuery): Promise<Page<DeliveryJobDto>> {
    const { scope, page, pageSize } = query;
    const today = bangkokDateString(new Date());
    const where: Prisma.RequisitionWhereInput =
      scope === 'queue'
        ? { fulfillmentMethod: 'DELIVERY', status: 'PREPARED' }
        : scope === 'mine'
          ? { courierId: user.id, status: { in: ['ASSIGNED', 'OUT_FOR_DELIVERY'] } }
          : { courierId: user.id, status: 'DELIVERED' };

    if (scope === 'history') {
      const [rows, total] = await Promise.all([
        this.prisma.requisition.findMany({
          where,
          include: deliveryJobInclude,
          orderBy: [{ deliveredAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        this.prisma.requisition.count({ where }),
      ]);
      return { items: rows.map((r) => toDeliveryJobDto(r, null)), total, page, pageSize };
    }

    // queue / mine are small: sort by wanted date + slot in memory
    const rows = await this.prisma.requisition.findMany({ where, include: deliveryJobInclude });
    rows.sort(compareDeliveryJobs);
    const items = rows.slice((page - 1) * pageSize, page * pageSize);
    return {
      items: items.map((r) => toDeliveryJobDto(r, today)),
      total: rows.length,
      page,
      pageSize,
    };
  }

  /** GET /deliveries/{id}: a job in the queue, or one of my own jobs; anything else 404. */
  async get(user: AuthUser, id: number): Promise<RequisitionDto> {
    const r = await this.prisma.requisition.findUnique({
      where: { id },
      include: requisitionInclude,
    });
    const visible =
      r?.fulfillmentMethod === 'DELIVERY' && (r.status === 'PREPARED' || r.courierId === user.id);
    if (!r || !visible) throw AppException.notFound();
    return toRequisitionDto(r);
  }

  /** A delivery requisition; pickups / unknown ids -> 404. */
  private async findJob(id: number) {
    const r = await this.prisma.requisition.findUnique({ where: { id } });
    if (!r || r.fulfillmentMethod !== 'DELIVERY') throw AppException.notFound();
    return r;
  }

  /** A job taken by this courier; someone else's job -> 404 (BR-9 style). */
  private async findOwnJob(id: number, courierId: number) {
    const r = await this.findJob(id);
    if (r.courierId !== courierId) throw AppException.notFound();
    return r;
  }

  private async getDto(id: number): Promise<RequisitionDto> {
    const r = await this.prisma.requisition.findUniqueOrThrow({
      where: { id },
      include: requisitionInclude,
    });
    return toRequisitionDto(r);
  }

  // ---------------------------------------------------------------- status changes

  /** POST /deliveries/{id}/accept — PREPARED → ASSIGNED; only one courier wins a race (BR-D4, BR-D10). */
  async accept(user: AuthUser, id: number): Promise<RequisitionDto> {
    const r = await this.findJob(id);
    assertTransition(r.status, 'assign');
    if (!(await this.availability.isAvailable(user.id))) {
      throw AppException.invalidTransition(
        'คุณตั้งสถานะเป็น "ไม่พร้อมรับงาน" กรุณาเปลี่ยนเป็น "พร้อมรับงาน" ก่อนรับงาน',
      );
    }
    await this.prisma.$transaction((tx) =>
      transitionRequisition(
        tx,
        id,
        'assign',
        { courierId: user.id, assignedAt: new Date() },
        { fulfillmentMethod: 'DELIVERY' },
      ),
    );
    return this.getDto(id);
  }

  /** POST /deliveries/{id}/release — ASSIGNED → PREPARED (back to the queue), own job only. */
  async release(user: AuthUser, id: number): Promise<RequisitionDto> {
    const r = await this.findOwnJob(id, user.id);
    assertTransition(r.status, 'release');
    await this.prisma.$transaction((tx) =>
      transitionRequisition(
        tx,
        id,
        'release',
        { courierId: null, assignedAt: null },
        { courierId: user.id },
      ),
    );
    return this.getDto(id);
  }

  /** POST /deliveries/{id}/start — ASSIGNED → OUT_FOR_DELIVERY once the wanted date is reached. */
  async start(user: AuthUser, id: number): Promise<RequisitionDto> {
    const r = await this.findOwnJob(id, user.id);
    assertTransition(r.status, 'start');
    assertDeliveryDateReached(r.deliveryDate!, bangkokDateString(new Date()));

    await this.prisma.$transaction(async (tx) => {
      await transitionRequisition(
        tx,
        id,
        'start',
        { outForDeliveryAt: new Date() },
        { courierId: user.id },
      );
      await this.notifications.notifyUser(tx, r.requesterId, {
        type: 'DELIVERY_STARTED',
        refType: 'REQUISITION',
        refId: id,
        message: NotificationMessages.deliveryStarted(r.number, user.name),
      });
    });
    return this.getDto(id);
  }

  /** POST /deliveries/{id}/deliver — OUT_FOR_DELIVERY → DELIVERED with the handover record. */
  async deliver(
    user: AuthUser,
    id: number,
    input: DeliverInput,
    photos: Buffer[],
  ): Promise<RequisitionDto> {
    const r = await this.findOwnJob(id, user.id);
    assertTransition(r.status, 'deliver');
    const dropOff = r.handoverMethod === 'DROP_OFF';
    validateDeliveryEvidence({ handoverMethod: r.handoverMethod!, photoCount: photos.length });
    const contents = await Promise.all(photos.map(normalizePhoto));

    await this.prisma.$transaction(async (tx) => {
      await transitionRequisition(
        tx,
        id,
        'deliver',
        {
          deliveredAt: new Date(),
          deliveryResultNote: input.note,
        },
        { courierId: user.id },
      );
      for (const content of contents) {
        await tx.deliveryPhoto.create({
          data: { requisitionId: id, content, mimeType: PHOTO_MIME },
        });
      }
      await this.notifications.notifyUser(tx, r.requesterId, {
        type: 'DELIVERED',
        refType: 'REQUISITION',
        refId: id,
        message: NotificationMessages.delivered(r.number, dropOff),
      });
      await this.supplyReviews.remindInTx(tx, id);
    });
    return this.getDto(id);
  }

  // ---------------------------------------------------------------- evidence

  /** GET /requisitions/{id}/delivery-photos/{photoId}: requester (own), officer, courier of the job. */
  async photo(user: AuthUser, requisitionId: number, photoId: number) {
    const photo = await this.prisma.deliveryPhoto.findFirst({
      where: { id: photoId, requisitionId },
      include: { requisition: { select: { requesterId: true, courierId: true } } },
    });
    const allowed =
      photo &&
      (user.role === 'OFFICER' ||
        (user.role === 'REQUESTER' && photo.requisition.requesterId === user.id) ||
        (user.role === 'COURIER' && photo.requisition.courierId === user.id));
    if (!photo || !allowed) throw AppException.notFound();
    return { content: Buffer.from(photo.content), mimeType: photo.mimeType };
  }
}
