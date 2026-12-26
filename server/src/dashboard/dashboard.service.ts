import { Injectable } from '@nestjs/common';
import { bangkokMonthRange, bangkokParts, toBangkokIso } from '../common/time/bangkok';
import { isLowStock } from '../materials/low-stock';
import { PrismaService } from '../prisma/prisma.service';
import { displayLocation } from '../requisitions/requisition.rules';
import { ISSUED_STATUSES } from '../stock/stock.calc';
import { fiscalYearOf } from '../reports/fiscal-year';
import { ReportsService } from '../reports/reports.service';
import { StockService } from '../stock/stock.service';
import { lastMonths, monthlyTrend, topIssued } from './dashboard.calc';

const TREND_MONTHS = 6;
const LIST_LIMIT = 5;

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly reports: ReportsService,
  ) {}

  /**
   * PUT /dashboard/budget/:fiscalYear — หัวหน้าภาควิชาตั้งหรือแก้งบประมาณค่าวัสดุของปีงบ
   * แยก 2 แหล่งเงิน ค่า null = ยังไม่ทราบงบของแหล่งนั้น (ลบค่าที่เคยตั้งไว้)
   */
  async setBudget(
    fiscalYear: number,
    input: { stateBudget: number | null; revenue: number | null },
    headId: number,
  ) {
    const amounts = { STATE_BUDGET: input.stateBudget, REVENUE: input.revenue } as const;
    await this.prisma.$transaction(
      (Object.keys(amounts) as (keyof typeof amounts)[]).map((fundSource) => {
        const amount = amounts[fundSource];
        const where = { fiscalYear_fundSource: { fiscalYear, fundSource } };
        return amount === null
          ? this.prisma.budget.deleteMany({ where: { fiscalYear, fundSource } })
          : this.prisma.budget.upsert({
              where,
              create: { fiscalYear, fundSource, amount, updatedById: headId },
              update: { amount, updatedById: headId },
            });
      }),
    );
    return { fiscalYear, stateBudget: input.stateBudget, revenue: input.revenue };
  }

  /** GET /dashboard — ภาพรวมสำหรับหัวหน้าภาควิชา (ข้อมูล ณ ตอนเรียก, เดือนตามเวลาไทย) */
  async summary(now = new Date()) {
    const { year, month } = bangkokParts(now);
    const months = lastMonths({ year, month }, TREND_MONTHS);
    const trendStart = bangkokMonthRange(months[0].year, months[0].month).start;
    const thisMonth = bangkokMonthRange(year, month);

    const fiscalYear = fiscalYearOf(now);
    const [statusCounts, openPurchaseRequests, materials, pending, issuedItems, yearly, breakdown] =
      await Promise.all([
        this.prisma.requisition.groupBy({
          by: ['status'],
          where: { status: { in: ['PENDING', 'ACKNOWLEDGED'] } },
          _count: { _all: true },
        }),
        this.prisma.purchaseRequest.count({
          where: { status: { in: ['PENDING', 'IN_PROGRESS'] } },
        }),
        this.prisma.material.findMany({
          where: { archivedAt: null },
          select: { id: true, code: true, name: true, unit: true, reorderPoint: true },
        }),
        this.prisma.requisition.findMany({
          where: { status: 'PENDING' },
          include: {
            requester: { select: { name: true } },
            room: { select: { name: true } },
            _count: { select: { items: true } },
          },
          orderBy: [{ requestedAt: 'asc' }, { id: 'asc' }],
          take: LIST_LIMIT,
        }),
        this.prisma.requisitionItem.findMany({
          where: {
            issuedQty: { gt: 0 },
            requisition: { status: { in: ISSUED_STATUSES }, acknowledgedAt: { gte: trendStart } },
          },
          select: {
            requisitionId: true,
            materialId: true,
            issuedQty: true,
            requisition: { select: { acknowledgedAt: true } },
          },
        }),
        this.reports.yearly(fiscalYear),
        this.reports.breakdown(fiscalYear),
      ]);

    const stock = await this.stock.getStockSummary(materials.map((m) => m.id));
    const withStock = materials.map((m) => ({ ...m, ...stock.get(m.id)! }));
    const lowStock = withStock
      .filter((m) => isLowStock(m.balance, m.reorderPoint))
      .sort((a, b) => a.balance - b.balance || a.code.localeCompare(b.code));

    const lines = issuedItems.map((i) => ({
      requisitionId: i.requisitionId,
      materialId: i.materialId,
      issuedQty: i.issuedQty ?? 0,
      acknowledgedAt: i.requisition.acknowledgedAt!,
      at: bangkokParts(i.requisition.acknowledgedAt!),
    }));
    const byId = new Map(materials.map((m) => [m.id, m]));
    const count = (status: string) =>
      statusCounts.find((s) => s.status === status)?._count._all ?? 0;

    return {
      generatedAt: toBangkokIso(now),
      budget: {
        fiscalYear,
        amount: yearly.budget,
        spent: yearly.totalIssuedValue,
        remaining: yearly.remainingBudget,
        funds: yearly.funds,
        unspecifiedSpent: yearly.unspecifiedFundValue,
        months: yearly.months.map(({ year, month: m, issuedValue }) => ({
          year,
          month: m,
          issuedValue,
        })),
      },
      /** ผู้บริหารอยากรู้: ใคร / หมวดวัสดุไหน / ห้องไหน เบิกมากที่สุดในปีงบนี้ (ตามมูลค่า) */
      leaders: {
        totalIssuedValue: yearly.totalIssuedValue,
        requester: leader(breakdown.byRequester, (r) => r.requesterName),
        category: leader(breakdown.byCategory, (r) => r.categoryName),
        location: leader(breakdown.byLocation, (r) => r.location),
      },
      counts: {
        pendingRequisitions: count('PENDING'),
        preparingRequisitions: count('ACKNOWLEDGED'),
        openPurchaseRequests,
        lowStockMaterials: lowStock.length,
        outOfStockMaterials: lowStock.filter((m) => m.balance <= 0).length,
      },
      lowStock: lowStock.map(({ id, code, name, unit, balance, available, reorderPoint }) => ({
        id,
        code,
        name,
        unit,
        balance,
        available,
        reorderPoint,
      })),
      pendingRequisitions: pending.map((r) => ({
        id: r.id,
        number: r.number,
        requesterName: r.requester.name,
        location: displayLocation(r),
        itemCount: r._count.items,
        requestedAt: toBangkokIso(r.requestedAt),
      })),
      monthlyTrend: monthlyTrend(months, lines),
      topMaterialsThisMonth: topIssued(
        lines.filter(
          (l) => l.acknowledgedAt >= thisMonth.start && l.acknowledgedAt < thisMonth.end,
        ),
        LIST_LIMIT,
      ).flatMap(({ materialId, issuedQuantity }) => {
        const m = byId.get(materialId);
        return m ? [{ materialId, code: m.code, name: m.name, unit: m.unit, issuedQuantity }] : [];
      }),
    };
  }
}

function leader<
  T extends { issuedValue: number; issuedQuantity: number; requisitionCount: number },
>(rows: T[], name: (row: T) => string) {
  const top = rows[0];
  return top
    ? {
        name: name(top),
        issuedValue: top.issuedValue,
        issuedQuantity: top.issuedQuantity,
        requisitionCount: top.requisitionCount,
      }
    : null;
}
