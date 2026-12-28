import { Injectable, NotFoundException } from '@nestjs/common';
import { bangkokMonthRange, bangkokParts, toBangkokIso } from '../common/time/bangkok';
import { PrismaService } from '../prisma/prisma.service';
import { displayLocation } from '../requisitions/requisition.rules';
import { ISSUED_STATUSES } from '../stock/stock.calc';
import { fiscalYearMonths, fiscalYearRange, roundBaht } from './fiscal-year';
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
        this.prisma.stockReceipt.findMany({ where: { receivedAt: { lt: range.end }, openingStock: null } }),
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
          where: { status: 'DONE', completedAt: { gte: range.start, lt: range.end } },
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
        receipts: receipts.filter((r) => !r.isMonthlyOpening).map((r) => ({
          materialId: r.materialId,
          quantity: r.quantity,
          at: r.receivedAt,
        })),
        monthlyOpenings: receipts.filter((r) => r.isMonthlyOpening).map((r) => ({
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

  /**
   * GET /reports/yearly — สรุปทั้งปีงบประมาณ (1 ต.ค. – 30 ก.ย.)
   * มูลค่า = จำนวนที่จ่าย × ราคาต่อหน่วยปัจจุบันของวัสดุ (ระบบไม่เก็บราคาย้อนหลัง)
   */
  async yearly(fiscalYear: number) {
    const range = fiscalYearRange(fiscalYear);
    const [materials, openings, receipts, issuedItems, budget] = await Promise.all([
      this.prisma.material.findMany({
        select: { id: true, code: true, name: true, unit: true, unitPriceSatang: true },
      }),
      this.prisma.openingStock.findMany({ where: { recordedAt: { lt: range.end } } }),
      this.prisma.stockReceipt.findMany({ where: { receivedAt: { lt: range.end }, openingStock: null } }),
      this.prisma.requisitionItem.findMany({
        where: {
          issuedQty: { not: null },
          requisition: { status: { in: ISSUED_STATUSES }, acknowledgedAt: { lt: range.end } },
        },
        select: {
          requisitionId: true,
          materialId: true,
          issuedQty: true,
          stateBudgetIssuedQty: true,
          requisition: { select: { acknowledgedAt: true, fundSource: true } },
        },
      }),
      this.prisma.budget.findMany({ where: { fiscalYear } }),
    ]);

    const price = new Map(materials.map((m) => [m.id, priceBaht(m.unitPriceSatang)]));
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
    ).map((row) => {
      const unitPrice = price.get(row.materialId) ?? 0;
      return { ...row, unitPrice, issuedValue: roundBaht(row.issued * unitPrice) };
    });

    const inYear = issuedItems
      .filter((i) => i.requisition.acknowledgedAt! >= range.start)
      .map((i) => ({ ...i, at: bangkokParts(i.requisition.acknowledgedAt!) }));
    const months = fiscalYearMonths(fiscalYear).map(({ year, month }) => {
      const lines = inYear.filter((i) => i.at.year === year && i.at.month === month);
      return {
        year,
        month,
        requisitionCount: new Set(lines.map((l) => l.requisitionId)).size,
        issuedQuantity: lines.reduce((sum, l) => sum + (l.issuedQty ?? 0), 0),
        issuedValue: roundBaht(
          lines.reduce((sum, l) => sum + (l.issuedQty ?? 0) * (price.get(l.materialId) ?? 0), 0),
        ),
      };
    });
    const totalIssuedValue = roundBaht(months.reduce((sum, m) => sum + m.issuedValue, 0));
    const spentBy = (fund: FundSourceValue | null) =>
      roundBaht(
        inYear
          .flatMap((item) => fundPortions(item, item.requisition.fundSource)
            .map((part) => ({ ...part, value: part.qty * (price.get(item.materialId) ?? 0) })))
          .reduce((sum, line) => sum + (line.fundSource === fund ? line.value : 0), 0),
      );
    const funds = (['STATE_BUDGET', 'REVENUE'] as const).map((fundSource) => {
      const amount = budget.find((b) => b.fundSource === fundSource)?.amount ?? null;
      const spent = spentBy(fundSource);
      return {
        fundSource,
        budget: amount,
        spent,
        remaining: amount === null ? null : roundBaht(amount - spent),
      };
    });
    const totalBudget = budget.length
      ? roundBaht(budget.reduce((sum, b) => sum + b.amount, 0))
      : null;

    return {
      fiscalYear,
      budget: totalBudget,
      totalIssuedValue,
      remainingBudget: totalBudget === null ? null : roundBaht(totalBudget - totalIssuedValue),
      funds,
      unspecifiedFundValue: spentBy(null),
      months,
      summary,
    };
  }

  /**
   * GET /reports/breakdown — การจ่ายวัสดุแยกตามผู้เบิกและสถานที่
   * ทั้งปีงบประมาณ หรือเฉพาะเดือน `month` ในปีงบนั้น
   */
  async breakdown(fiscalYear: number, month?: number) {
    const range = breakdownRange(fiscalYear, month);
    const requisitions = await this.prisma.requisition.findMany({
      where: {
        status: { in: ISSUED_STATUSES },
        acknowledgedAt: { gte: range.start, lt: range.end },
      },
      include: {
        requester: { select: { id: true, name: true } },
        room: { select: { name: true } },
        items: {
          select: {
            issuedQty: true,
            stateBudgetIssuedQty: true,
            material: {
              select: { unitPriceSatang: true, category: { select: { id: true, name: true } } },
            },
          },
        },
      },
    });

    const byRequester = new Map<
      number,
      BreakdownRow & { requesterId: number; requesterName: string }
    >();
    const byLocation = new Map<
      string,
      BreakdownRow & { location: string; type: 'ROOM_ACTIVITY' | 'OFFICIAL' }
    >();
    const byCategory = new Map<
      number,
      BreakdownRow & { categoryId: number; categoryName: string }
    >();
    const byFund = new Map<string, BreakdownRow & { fundSource: FundSourceValue | null }>();
    for (const r of requisitions) {
      const lines = r.items.flatMap((item) => fundPortions(item, r.fundSource).map((part) => ({
        ...part,
        value: part.qty * priceBaht(item.material.unitPriceSatang),
        category: item.material.category,
      })));
      const addAll = <T extends BreakdownRow>(
        map: Map<string | number, T>,
        key: string | number,
        init: () => T,
      ) => {
        const row = map.get(key) ?? init();
        addLines(row, lines);
        map.set(key, row);
      };
      addAll(byRequester, r.requesterId, () => ({
        requesterId: r.requesterId,
        requesterName: r.requester.name,
        ...emptyRow(),
      }));
      const location = r.type === 'OFFICIAL' ? 'งานราชการ' : displayLocation(r) || '-';
      addAll(byLocation, `${r.type}:${location}`, () => ({
        location,
        type: r.type,
        ...emptyRow(),
      }));
      for (const fundSource of new Set(lines.map((line) => line.fundSource))) {
        const key = fundSource ?? 'NONE';
        const row = byFund.get(key) ?? { fundSource, ...emptyRow() };
        addLines(row, lines.filter((line) => line.fundSource === fundSource));
        byFund.set(key, row);
      }
      const categories = new Map<number, typeof lines>();
      for (const l of lines)
        categories.set(l.category.id, [...(categories.get(l.category.id) ?? []), l]);
      for (const [id, catLines] of categories) {
        const row = byCategory.get(id) ?? {
          categoryId: id,
          categoryName: catLines[0].category.name,
          ...emptyRow(),
        };
        addLines(row, catLines);
        byCategory.set(id, row);
      }
    }

    return {
      fiscalYear,
      month: month ?? null,
      byRequester: sortRows(byRequester.values()),
      byLocation: sortRows(byLocation.values()),
      byCategory: sortRows(byCategory.values()),
      byFund: sortRows(byFund.values()),
    };
  }

  /**
   * GET /reports/breakdown/requesters/:requesterId — รายละเอียดการเบิกของผู้เบิก 1 คน
   * ในช่วงเดียวกับ breakdown: สรุปรายวัสดุ และรายการใบเบิกวัสดุที่จ่ายแล้ว
   */
  async requesterBreakdown(requesterId: number, fiscalYear: number, month?: number) {
    const requester = await this.prisma.user.findUnique({
      where: { id: requesterId },
      select: { id: true, name: true },
    });
    if (!requester) throw new NotFoundException('ไม่พบผู้เบิก');
    const range = breakdownRange(fiscalYear, month);
    const requisitions = await this.prisma.requisition.findMany({
      where: {
        requesterId,
        status: { in: ISSUED_STATUSES },
        acknowledgedAt: { gte: range.start, lt: range.end },
      },
      orderBy: [{ acknowledgedAt: 'asc' }, { id: 'asc' }],
      include: {
        room: { select: { name: true } },
        items: {
          orderBy: { id: 'asc' },
          select: {
            issuedQty: true,
            stateBudgetIssuedQty: true,
            material: {
              select: { id: true, code: true, name: true, unit: true, unitPriceSatang: true },
            },
          },
        },
      },
    });

    type MaterialRow = {
      materialId: number;
      code: string;
      name: string;
      unit: string;
      unitPrice: number;
      issuedQuantity: number;
      issuedValue: number;
    };
    const byMaterial = new Map<number, MaterialRow>();
    let issuedQuantity = 0;
    let issuedValue = 0;
    let stateBudgetValue = 0;
    let revenueValue = 0;
    const rows = requisitions.map((r) => {
      const items = r.items
        .filter((i) => (i.issuedQty ?? 0) > 0)
        .map((i) => {
          const qty = i.issuedQty ?? 0;
          const unitPrice = priceBaht(i.material.unitPriceSatang);
          const value = qty * unitPrice;
          const m = byMaterial.get(i.material.id) ?? {
            materialId: i.material.id,
            code: i.material.code,
            name: i.material.name,
            unit: i.material.unit,
            unitPrice,
            issuedQuantity: 0,
            issuedValue: 0,
          };
          m.issuedQuantity += qty;
          m.issuedValue += value;
          byMaterial.set(i.material.id, m);
          issuedQuantity += qty;
          issuedValue += value;
          for (const part of fundPortions(i, r.fundSource)) {
            if (part.fundSource === 'STATE_BUDGET') stateBudgetValue += part.qty * unitPrice;
            if (part.fundSource === 'REVENUE') revenueValue += part.qty * unitPrice;
          }
          return {
            code: i.material.code,
            name: i.material.name,
            unit: i.material.unit,
            unitPrice,
            issuedQuantity: qty,
            issuedValue: roundBaht(value),
          };
        });
      return {
        id: r.id,
        number: r.number,
        issuedAt: toBangkokIso(r.acknowledgedAt!),
        location: r.type === 'OFFICIAL' ? 'งานราชการ' : displayLocation(r) || '-',
        fundSource: r.fundSource,
        mixedFunds: r.items.some((item) => (item.stateBudgetIssuedQty ?? 0) > 0)
          && r.items.some((item) => item.stateBudgetIssuedQty !== null && (item.issuedQty ?? 0) > item.stateBudgetIssuedQty),
        issuedValue: roundBaht(items.reduce((sum, i) => sum + i.issuedValue, 0)),
        items,
      };
    });

    return {
      fiscalYear,
      month: month ?? null,
      requesterId: requester.id,
      requesterName: requester.name,
      requisitionCount: requisitions.length,
      issuedQuantity,
      issuedValue: roundBaht(issuedValue),
      stateBudgetValue: roundBaht(stateBudgetValue),
      revenueValue: roundBaht(revenueValue),
      materials: [...byMaterial.values()]
        .map((m) => ({ ...m, issuedValue: roundBaht(m.issuedValue) }))
        .sort((a, b) => b.issuedValue - a.issuedValue || b.issuedQuantity - a.issuedQuantity),
      requisitions: rows,
    };
  }
}

/** ราคาต่อหน่วยเป็นบาท (ยังไม่ระบุราคา = 0) */
const priceBaht = (satang: number | null) => (satang ?? 0) / 100;

/** ช่วงเวลาของรายงานแยก: ทั้งปีงบประมาณ หรือเฉพาะเดือนในปีงบนั้น (ต.ค.–ธ.ค. อยู่ในปี ค.ศ. ก่อนหน้า) */
function breakdownRange(fiscalYear: number, month?: number) {
  return month
    ? bangkokMonthRange(month >= 10 ? fiscalYear - 1 : fiscalYear, month)
    : fiscalYearRange(fiscalYear);
}

type FundSourceValue = 'STATE_BUDGET' | 'REVENUE';
function fundPortions(
  item: { issuedQty: number | null; stateBudgetIssuedQty: number | null },
  legacyFund: FundSourceValue | null,
): { fundSource: FundSourceValue | null; qty: number }[] {
  const total = item.issuedQty ?? 0;
  if (item.stateBudgetIssuedQty === null || total === 0) return [{ fundSource: legacyFund, qty: total }];
  return ([
    { fundSource: 'STATE_BUDGET', qty: item.stateBudgetIssuedQty },
    { fundSource: 'REVENUE', qty: total - item.stateBudgetIssuedQty },
  ] as const).filter((part) => part.qty > 0);
}
/** ยอดของ 1 แถวในรายงานแยก: มูลค่ารวม และแยกตามแหล่งเงิน (ส่วนที่เหลือ = ไม่ได้ระบุแหล่งเงิน) */
type BreakdownRow = {
  requisitionCount: number;
  issuedQuantity: number;
  issuedValue: number;
  stateBudgetValue: number;
  revenueValue: number;
};
const emptyRow = (): BreakdownRow => ({
  requisitionCount: 0,
  issuedQuantity: 0,
  issuedValue: 0,
  stateBudgetValue: 0,
  revenueValue: 0,
});
function addLines(
  row: BreakdownRow,
  lines: { fundSource: FundSourceValue | null; qty: number; value: number }[],
) {
  row.requisitionCount += 1;
  for (const l of lines) {
    row.issuedQuantity += l.qty;
    row.issuedValue += l.value;
    if (l.fundSource === 'STATE_BUDGET') row.stateBudgetValue += l.value;
    if (l.fundSource === 'REVENUE') row.revenueValue += l.value;
  }
}
function sortRows<T extends BreakdownRow>(rows: Iterable<T>): T[] {
  return [...rows]
    .map((row) => ({
      ...row,
      issuedValue: roundBaht(row.issuedValue),
      stateBudgetValue: roundBaht(row.stateBudgetValue),
      revenueValue: roundBaht(row.revenueValue),
    }))
    .sort((a, b) => b.issuedValue - a.issuedValue || b.issuedQuantity - a.issuedQuantity);
}
