import { Injectable } from '@nestjs/common';
import { Prisma, type FundSource } from '@prisma/client';
import { ImagePixelLimitError, normalizeUploadedImage } from '../common/images/upload-image';
import { API_PREFIX } from '../app.setup';
import { AppException } from '../common/errors/app.exception';
import { absoluteUrl } from '../common/http/public-url';
import { paginate, Page } from '../common/http/pagination';
import { PrismaService, type Db, type Tx } from '../prisma/prisma.service';
import { StockService } from '../stock/stock.service';
import type { StockFigures } from '../stock/stock.calc';
import { recordStockReceipt } from '../stock-receipts/stock-receipts.service';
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
  fundBalances: Record<FundSource, number>;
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
  categoryId?: number;
  categoryName?: string;
  unit: string;
  model: string | null;
  imageUrl?: string | null;
  openingQuantity?: number;
  unitPrice?: number | null;
  reorderPoint?: number;
  receiveQuantity?: number;
  receiveFundSource?: FundSource;
}

const include = {
  category: { select: { name: true } },
  image: { select: { updatedAt: true } },
} satisfies Prisma.MaterialInclude;

const MATERIAL_IMAGE_PIXELS = 64_000_000;

function cleanCategoryName(name: string) {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ');
}

async function resolveCategoryId(tx: Prisma.TransactionClient, id?: number, name?: string) {
  if (id !== undefined) return id;
  const clean = cleanCategoryName(name ?? '');
  if (!clean) throw AppException.field('categoryName', 'กรุณาระบุหมวดหมู่วัสดุ');

  const categories = await tx.category.findMany({
    select: { id: true, name: true },
    orderBy: { id: 'asc' },
  });
  const key = clean.normalize('NFKC').toLowerCase();
  const existing = categories.find((category) => cleanCategoryName(category.name).normalize('NFKC').toLowerCase() === key);
  return existing?.id ?? (await tx.category.create({ data: { name: clean }, select: { id: true } })).id;
}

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
    fundBalances: stock.fundBalances,
  };
}

async function normalizeImage(buffer?: Buffer): Promise<Uint8Array<ArrayBuffer> | undefined> {
  if (!buffer) return undefined;
  try {
    return await normalizeUploadedImage(buffer, { width: 1200, height: 1200, limitInputPixels: MATERIAL_IMAGE_PIXELS, format: 'webp' });
  } catch (error) {
    if (error instanceof ImagePixelLimitError) {
      throw AppException.field('image', 'ความละเอียดเกิน 64 ล้านพิกเซล กรุณาย่อขนาดรูปแล้วลองใหม่');
    }
    if ((error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') {
      throw AppException.field('image', 'เซิร์ฟเวอร์ไม่มีตัวแปลงสำหรับรูปแบบนี้ กรุณาบันทึกเป็น JPG หรือ PNG แล้วลองใหม่');
    }
    if (error instanceof Error && error.message.includes('unsupported image format')) {
      throw AppException.field('image', 'ระบบไม่รู้จักรูปแบบของไฟล์นี้ กรุณาเปิดไฟล์แล้วบันทึกเป็น JPG หรือ PNG');
    }
    throw AppException.field('image', 'ไฟล์รูปเสียหายหรือเข้ารหัสในรูปแบบที่แปลงไม่ได้ กรุณาบันทึกเป็น JPG หรือ PNG แล้วลองใหม่');
  }
}

function materialWriteError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') throw AppException.field('code', 'รหัสวัสดุนี้ถูกใช้แล้ว');
    if (error.code === 'P2003') throw AppException.field('categoryId', 'ไม่พบหมวดหมู่ที่เลือก');
    if (error.code === 'P2025') throw AppException.notFound();
  }
  throw error;
}

async function findInitialReceipt(db: Db, id: number) {
  const material = await db.material.findUnique({
    where: { id, archivedAt: null },
    select: {
      openingStock: { select: { id: true, quantity: true, fundSource: true, recordedAt: true, stockReceiptId: true } },
      stockReceipts: {
        orderBy: { id: 'asc' },
        take: 1,
        select: { id: true, quantity: true, fundSource: true, createdAt: true },
      },
    },
  });
  if (!material) throw AppException.notFound();

  const { openingStock, stockReceipts: [receipt] } = material;
  if (openingStock && receipt && openingStock.stockReceiptId === receipt.id) {
    return { quantity: receipt.quantity, fundSource: openingStock.fundSource, openingId: openingStock.id, receiptId: receipt.id };
  }
  if (openingStock && openingStock.stockReceiptId === null && (!receipt || openingStock.recordedAt <= receipt.createdAt)) {
    return { quantity: openingStock.quantity, fundSource: openingStock.fundSource, openingId: openingStock.id };
  }
  return receipt ? { quantity: receipt.quantity, fundSource: receipt.fundSource, receiptId: receipt.id } : null;
}

async function correctInitialReceipt(
  tx: Tx,
  id: number,
  quantity: number | undefined,
  fundSource: FundSource | undefined,
) {
  if (quantity === undefined && fundSource === undefined) return;
  const first = await findInitialReceipt(tx, id);
  if (!first) {
    const field = quantity !== undefined ? 'initialReceiptQuantity' : 'initialReceiptFundSource';
    throw AppException.field(field, 'ยังไม่มีประวัติรับเข้าวัสดุให้แก้ไข');
  }

  const fundChanged = fundSource !== undefined && fundSource !== first.fundSource;
  const quantityChanged = quantity !== undefined && quantity !== first.quantity;
  if (!fundChanged && !quantityChanged) return;

  const data = { quantity, fundSource };
  if (first.openingId !== undefined) {
    await tx.openingStock.update({ where: { id: first.openingId }, data });
  }
  if (first.receiptId !== undefined) {
    await tx.stockReceipt.update({ where: { id: first.receiptId }, data });
  }

  return { previousFund: first.fundSource, fundChanged, quantityChanged };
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

  async initialReceipt(id: number): Promise<{ quantity: number | null; fundSource: FundSource | null }> {
    const receipt = await findInitialReceipt(this.prisma, id);
    return { quantity: receipt?.quantity ?? null, fundSource: receipt?.fundSource ?? null };
  }

  async create(input: MaterialInput, officerId: number, baseUrl: string, image?: Buffer) {
    const { openingQuantity = 0, unitPrice, categoryId, categoryName, receiveQuantity, receiveFundSource, ...data } = input;
    const content = await normalizeImage(image);
    return this.stock.runExclusive(() => this.prisma.$transaction(async (tx) => {
      const existing = receiveQuantity === undefined ? null : await tx.material.findUnique({
        where: { code: data.code, archivedAt: null },
        include,
      });
      const created = existing
        ? (data.reorderPoint === undefined
          ? existing
          : await tx.material.update({ where: { id: existing.id }, data: { reorderPoint: data.reorderPoint }, include }))
        : await tx.material.create({
        data: {
          ...data,
          categoryId: await resolveCategoryId(tx, categoryId, categoryName),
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
      });
      if (receiveQuantity !== undefined) {
        await recordStockReceipt(tx, officerId, { materialId: created.id, quantity: receiveQuantity, fundSource: receiveFundSource, note: null });
      }
      return materialDto(created, await this.stock.getOne(created.id, tx), baseUrl);
    }).catch(materialWriteError));
  }

  async update(
    id: number,
    input: MaterialInput & { initialReceiptQuantity?: number; initialReceiptFundSource?: FundSource },
    officerId: number,
    baseUrl: string,
    image?: Buffer,
  ) {
    const { openingQuantity, unitPrice, categoryId, categoryName, receiveQuantity, receiveFundSource, initialReceiptQuantity, initialReceiptFundSource, ...data } = input;
    const content = await normalizeImage(image);
    return this.stock.runExclusive(() =>
      this.prisma
        .$transaction(async (tx) => {
          let openingStock:
            Prisma.OpeningStockUncheckedUpdateOneWithoutMaterialNestedInput | undefined;
          if (openingQuantity !== undefined) {
            const stock = await this.stock.getOne(id, tx);
            const delta = openingQuantity - stock.opening;
            const openingFund = await tx.openingStock.findUnique({ where: { materialId: id }, select: { fundSource: true } });
            if (delta < 0 && (stock.available + delta < 0 || stock.fundBalances[openingFund?.fundSource ?? 'STATE_BUDGET'] + delta < 0)) {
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
              categoryId: await resolveCategoryId(tx, categoryId, categoryName),
              ...(unitPrice !== undefined && {
                unitPriceSatang: unitPrice === null ? null : Math.round(unitPrice * 100),
              }),
              openingStock,
              image: content ? { upsert: { create: { content }, update: { content } } } : undefined,
            },
            include,
          });
          if (receiveQuantity !== undefined) {
            await recordStockReceipt(tx, officerId, { materialId: id, quantity: receiveQuantity, fundSource: receiveFundSource, note: null });
          }
          const correction = await correctInitialReceipt(tx, id, initialReceiptQuantity, initialReceiptFundSource);
          const stock = await this.stock.getOne(id, tx);
          if (correction && stock.fundBalances[correction.previousFund] < 0) {
            if (correction.fundChanged) {
              throw AppException.field('initialReceiptFundSource', 'เปลี่ยนแหล่งเงินไม่ได้ เพราะแหล่งเงินเดิมจะเหลือวัสดุไม่พอกับยอดที่เบิกจ่ายไปแล้ว');
            }
            throw AppException.field('initialReceiptQuantity', 'ลดจำนวนรับเข้าไม่ได้ เพราะยอดของแหล่งเงินนี้จะไม่พอกับจำนวนที่เบิกจ่ายไปแล้ว');
          }
          if (correction?.quantityChanged && stock.available < 0) {
            throw AppException.field('initialReceiptQuantity', 'ลดจำนวนรับเข้าไม่ได้ เพราะยอดคงเหลือจะไม่พอกับจำนวนที่จองไว้');
          }
          return materialDto(updated, stock, baseUrl);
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
