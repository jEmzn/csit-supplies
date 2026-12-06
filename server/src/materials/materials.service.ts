import { Injectable } from '@nestjs/common';
import { absoluteUrl } from '../common/http/public-url';
import { paginate, Page } from '../common/http/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { StockService } from '../stock/stock.service';
import { countFrequency, MaterialSort, sortMaterials } from './material-sort';

export interface MaterialDto {
  id: number;
  code: string;
  name: string;
  categoryId: number;
  categoryName: string;
  imageUrl: string | null;
  model: string | null;
  unit: string;
  balance: number;
  available: number;
}

export interface MaterialQuery {
  q?: string;
  categoryId?: number;
  sort: MaterialSort;
  page: number;
  pageSize: number;
}

@Injectable()
export class MaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
  ) {}

  async list(query: MaterialQuery, userId: number, baseUrl: string): Promise<Page<MaterialDto>> {
    const materials = await this.prisma.material.findMany({
      where: query.categoryId !== undefined ? { categoryId: query.categoryId } : undefined,
      include: { category: true },
    });

    // contains on name or code, case-insensitive (done in JS: SQLite LIKE is ASCII-only case-insensitive)
    const needle = query.q?.toLocaleLowerCase();
    const filtered = needle
      ? materials.filter(
          (m) =>
            m.name.toLocaleLowerCase().includes(needle) ||
            m.code.toLocaleLowerCase().includes(needle),
        )
      : materials;

    let frequency = new Map<number, number>();
    if (query.sort === 'frequency') {
      const issued = await this.prisma.requisitionItem.findMany({
        where: { issuedQty: { gt: 0 }, requisition: { requesterId: userId } },
        select: { materialId: true },
      });
      frequency = countFrequency(issued.map((i) => i.materialId));
    }

    const sorted = sortMaterials(filtered, query.sort, frequency);
    const page = paginate(sorted, query.page, query.pageSize);
    const stock = await this.stock.getStockSummary(page.items.map((m) => m.id));

    return {
      ...page,
      items: page.items.map((m) => {
        const s = stock.get(m.id)!;
        return {
          id: m.id,
          code: m.code,
          name: m.name,
          categoryId: m.categoryId,
          categoryName: m.category.name,
          imageUrl: absoluteUrl(baseUrl, m.imageUrl),
          model: m.model,
          unit: m.unit,
          balance: s.balance,
          available: s.available,
        };
      }),
    };
  }
}
