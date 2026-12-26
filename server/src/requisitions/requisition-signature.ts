import sharp from 'sharp';
import { AppException } from '../common/errors/app.exception';

export const MAX_SIGNATURE_BYTES = 2 * 1024 * 1024;

export async function normalizeSignature(buffer?: Buffer): Promise<Uint8Array<ArrayBuffer>> {
  const invalid = () => AppException.field('signature', 'กรุณาเลือกไฟล์ลายเซ็น PNG หรือ JPEG ที่เปิดได้');
  if (!buffer?.length || buffer.length > MAX_SIGNATURE_BYTES) throw invalid();

  try {
    const image = sharp(buffer, { failOn: 'error', limitInputPixels: 16_000_000 });
    const { format, pages } = await image.metadata();
    if ((format !== 'png' && format !== 'jpeg') || (pages ?? 1) > 1) throw invalid();
    const png = await image
      .rotate()
      .resize(720, 300, { fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    return Uint8Array.from(png);
  } catch {
    throw invalid();
  }
}
