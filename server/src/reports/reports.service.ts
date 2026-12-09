import { Injectable } from '@nestjs/common';
import { bangkokMonthRange, toBangkokIso } from '../common/time/bangkok';
import { PrismaService } from '../prisma/prisma.service';
import { displayLocation } from '../requisitions/requisition.rules';
import { ISSUED_STATUSES } from '../stock/stock.calc';
import { computeMonthlySummary } from './monthly-report.calc';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** GET /reports/monthly uses Bangkok month boundaries for each movement and request date. */
  async monthly(year: number, month: number) {
    const range = bangkokMonthRange(year, month);

    const [materials, openings, receipts, issuedItems, requisitions, purchaseRequestCount, demand] =
      await Promise.all([
        this.prisma.material.findMany({ select: { id: true, code: true, name: true, unit: true } }),
        this.prisma.openingStock.findMany({ where: { recordedAt: { lt: range.end } } }),
        this.prisma.stockReceipt.findMany({ where: { receivedAt: { lt: range.end } } }),
        this.prisma.requisitionItem.findMany({
          where: {
            issuedQty: { not: null },
            requisition: { status: { in: ISSUED_STATUSES }, acknowledgedAt: { lt: range.end } },
          },
          select: {
            materialId: true,
            issuedQty: true,
            requisition: { select: { acknowledgedAt: true } },
          },
        }),
        this.prisma.requisition.findMany({
          where: {
            status: { in: ISSUED_STATUSES },
            acknowledgedAt: { gte: range.start, lt: range.end },
          },
          include: {
            requester: { select: { id: true, name: true } },
            room: { select: { name: true } },
            items: {
              include: { material: { select: { name: true, unit: true } } },
              orderBy: { id: 'asc' },
            },
          },
          orderBy: [{ acknowledgedAt: 'asc' }, { id: 'asc' }],
        }),
        this.prisma.purchaseRequest.count({
          where: { createdAt: { gte: range.start, lt: range.end }, status: { not: 'CANCELLED' } },
        }),
        this.prisma.requisitionItem.groupBy({
          by: ['materialId'],
          where: {
            requisition: {
              requestedAt: { gte: range.start, lt: range.end },
              status: { not: 'CANCELLED' },
            },
          },
          _sum: { requestedQty: true },
        }),
      ]);

    const summary = computeMonthlySummary(
      materials,
      {
        openings: openings.map((o) => ({
          materialId: o.materialId,
          quantity: o.quantity,
          at: o.recordedAt,
        })),
        receipts: receipts.map((r) => ({
          materialId: r.materialId,
          quantity: r.quantity,
          at: r.receivedAt,
        })),
        issues: issuedItems.map((i) => ({
          materialId: i.materialId,
          quantity: i.issuedQty ?? 0,
          at: i.requisition.acknowledgedAt!,
        })),
      },
      range,
    );

    const requestedByMaterial = new Map(
      demand.map((item) => [item.materialId, item._sum.requestedQty ?? 0]),
    );

    return {
      year,
      month,
      purchaseRequestCount,
      summary: summary.map((row) => ({
        ...row,
        requested: requestedByMaterial.get(row.materialId) ?? 0,
      })),
      requisitions: requisitions.map((r) => ({
        requisitionId: r.id,
        number: r.number,
        requester: r.requester,
        location: displayLocation(r),
        issuedAt: toBangkokIso(r.acknowledgedAt!),
        items: r.items.map((i) => ({
          materialName: i.material.name,
          unit: i.material.unit,
          issuedQty: i.issuedQty ?? 0,
        })),
      })),
    };
  }
}
