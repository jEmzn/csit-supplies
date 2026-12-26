import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import sharp from 'sharp';
import { API_PREFIX } from '../app.setup';
import { AppException } from '../common/errors/app.exception';
import { absoluteUrl } from '../common/http/public-url';
import { paginate, Page } from '../common/http/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { StockService } from '../stock/stock.service';
import type { StockFigures } from '../stock/stock.calc';
import { countFrequency, MaterialSort, sortMaterials } from './material-sort';
import { isLowStock } from './low-stock';

export interface MaterialDto {
  id: number;
  code: string;
  name: string;
  categoryId: number;
  categoryName: string;
  imageUrl: string | null;
  model: string | null;
  unit: string;
  unitPrice: number | null;
  openingQuantity: number;
  balance: number;
  available: number;
  reorderPoint: number;
  lowStock: boolean;
}

export interface MaterialQuery {
  q?: string;
  categoryId?: number;
  includeArchived?: boolean;
  sort: MaterialSort;
  page: number;
  pageSize: number;
}

interface MaterialInput {
  code: string;
  name: string;
  categoryId: number;
  unit: string;
  model: string | null;
  imageUrl?: string | null;
  openingQuantity?: number;
  unitPrice?: number | null;
  reorderPoint?: number;
}

const include = {
  category: { select: { name: true } },
  image: { select: { updatedAt: true } },
} satisfies Prisma.MaterialInclude;

function materialDto(
  material: Prisma.MaterialGetPayload<{ include: typeof include }>,
  stock: StockFigures,
  baseUrl: string,
): MaterialDto {
  const {
    id,
    code,
    name,
    categoryId,
    category,
    image,
    imageUrl,
    model,
    unit,
    reorderPoint,
  } = material;
  const path = image
    ? `/${API_PREFIX}/materials/${id}/image?v=${image.updatedAt.getTime()}`
    : imageUrl;
  return {
    id,
    code,
    name,
    categoryId,
    categoryName: category.name,
    imageUrl: absoluteUrl(baseUrl, path),
    model,
    unit,
    unitPrice: material.unitPriceSatang === null ? null : material.unitPriceSatang / 100,
    openingQuantity: stock.opening,
    balance: stock.balance,
    available: stock.available,
    reorderPoint,
    lowStock: isLowStock(stock.balance, reorderPoint),
  };
}

async function normalizeImage(buffer?: Buffer): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (!buffer) return undefined;
  try {
    const image = sharp(buffer, { failOn: 'error', limitInputPixels: 16_000_000 });
    const { format, pages } = await image.metadata();
    if ((format === 'jpeg' || format === 'png' || format === 'webp') && (pages ?? 1) === 1) {
      const content = await image
        .rotate()
        .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
        .webp()
        .toBuffer();
      return Uint8Array.from(content);
    }
  } catch {
    // Invalid or unreadable files use the same field error.
  }
  throw AppException.field('image', 'กรุณาเลือกไฟล์รูปวัสดุ PNG, JPEG หรือ WebP ที่เปิดได้');
}

function materialWriteError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') throw AppException.field('code', 'รหัสวัสดุนี้ถูกใช้แล้ว');
    if (error.code === 'P2003') throw AppException.field('categoryId', 'ไม่พบหมวดหมู่ที่เลือก');
    if (error.code === 'P2025') throw AppException.notFound();
  }
  throw error;
}

@Injectable()
export class MaterialsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
  ) {}

  async list(query: MaterialQuery, userId: number, baseUrl: string): Promise<Page<MaterialDto>> {
    const materials = await this.prisma.material.findMany({
      where: { categoryId: query.categoryId, archivedAt: query.includeArchived ? undefined : null },
      include,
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
      items: page.items.map((m) => materialDto(m, stock.get(m.id)!, baseUrl)),
    };
  }

  async create(input: MaterialInput, officerId: number, baseUrl: string, image?: Buffer) {
    const { openingQuantity = 0, unitPrice, ...data } = input;
    const content = await normalizeImage(image);
    const created = await this.prisma.material
      .create({
        data: {
          ...data,
          unitPriceSatang: unitPrice == null ? null : Math.round(unitPrice * 100),
          openingStock:
            openingQuantity > 0
              ? {
                  create: {
                    quantity: openingQuantity,
                    recordedAt: new Date(),
                    recordedById: officerId,
                  },
                }
              : undefined,
          image: content ? { create: { content } } : undefined,
        },
        include,
      })
      .catch(materialWriteError);
    return materialDto(created, await this.stock.getOne(created.id), baseUrl);
  }

  async update(
    id: number,
    input: MaterialInput,
    officerId: number,
    baseUrl: string,
    image?: Buffer,
  ) {
    const { openingQuantity, unitPrice, ...data } = input;
    const content = await normalizeImage(image);
    return this.stock.runExclusive(() =>
      this.prisma
        .$transaction(async (tx) => {
          let openingStock:
            Prisma.OpeningStockUncheckedUpdateOneWithoutMaterialNestedInput | undefined;
          if (openingQuantity !== undefined) {
            const stock = await this.stock.getOne(id, tx);
            const delta = openingQuantity - stock.opening;
            if (delta < 0 && stock.available + delta < 0) {
              throw AppException.field(
                'openingQuantity',
                'ลดยอดตั้งต้นไม่ได้ เพราะยอดคงเหลือจะไม่พอกับจำนวนที่จ่ายหรือจองไว้',
              );
            }
            if (delta !== 0) {
              openingStock = {
                upsert: {
                  create: {
                    quantity: openingQuantity,
                    recordedAt: new Date(),
                    recordedById: officerId,
                  },
                  update: { quantity: openingQuantity },
                },
              };
            }
          }
          if (!content && data.imageUrl !== undefined)
            await tx.materialImage.deleteMany({ where: { materialId: id } });
          const updated = await tx.material.update({
            where: { id, archivedAt: null },
            data: {
              ...data,
              ...(unitPrice !== undefined && {
                unitPriceSatang: unitPrice === null ? null : Math.round(unitPrice * 100),
              }),
              openingStock,
              image: content ? { upsert: { create: { content }, update: { content } } } : undefined,
            },
            include,
          });
          return materialDto(updated, await this.stock.getOne(id, tx), baseUrl);
        })
        .catch(materialWriteError),
    );
  }

  async image(id: number): Promise<Buffer> {
    const image = await this.prisma.materialImage.findUnique({
      where: { materialId: id },
      select: { content: true },
    });
    if (!image) throw AppException.notFound();
    return Buffer.from(image.content);
  }

  async archive(id: number): Promise<void> {
    const pendingPurchase = {
      status: { in: ['PENDING', 'IN_PROGRESS'] },
    } satisfies Prisma.PurchaseRequestWhereInput;
    const result = await this.stock.runExclusive(() =>
      this.prisma.material.updateMany({
        where: {
          id,
          archivedAt: null,
          requisitionItems: {
            none: { requisition: { status: { in: ['PENDING', 'ACKNOWLEDGED'] } } },
          },
          purchaseRequests: { none: pendingPurchase },
          purchaseRequestItems: { none: { purchaseRequest: pendingPurchase } },
        },
        data: { archivedAt: new Date() },
      }),
    );
    if (result.count) return;
    const active = await this.prisma.material.findUnique({
      where: { id, archivedAt: null },
      select: { id: true },
    });
    if (!active) throw AppException.notFound();
    throw AppException.invalidTransition('ลบวัสดุไม่ได้ เนื่องจากยังมีใบเบิกหรือคำขอจัดซื้อที่ดำเนินการอยู่');
  }
}
