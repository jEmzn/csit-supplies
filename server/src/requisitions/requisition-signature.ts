import { AppException } from '../common/errors/app.exception';
import { normalizeUploadedImage } from '../common/images/upload-image';

export const MAX_SIGNATURE_BYTES = 2 * 1024 * 1024;

export async function normalizeSignature(buffer?: Buffer): Promise<Uint8Array<ArrayBuffer>> {
  const invalid = () => AppException.field('signature', 'ไม่สามารถเปิดไฟล์รูปลายเซ็นนี้ได้ กรุณาเลือกรูปอื่น');
  if (!buffer?.length || buffer.length > MAX_SIGNATURE_BYTES) throw invalid();

  try {
    return await normalizeUploadedImage(buffer, { width: 720, height: 300, limitInputPixels: 16_000_000, format: 'png' });
  } catch {
    throw invalid();
  }
}
