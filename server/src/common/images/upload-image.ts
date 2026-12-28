import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

interface ImageOutput {
  width: number;
  height: number;
  limitInputPixels: number;
  format: 'webp' | 'png';
  quality?: number;
}

const run = promisify(execFile);
const commandOptions = { timeout: 10_000, maxBuffer: 32 * 1024 };
const heifBrands = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1']);

export class ImagePixelLimitError extends Error {
  constructor() {
    super('Input image exceeds pixel limit');
  }
}

function checkDimensions(width: number, height: number, limit: number) {
  if (!(width > 0 && height > 0)) throw new Error('Invalid image dimensions');
  if (width * height > limit) throw new ImagePixelLimitError();
}

function alternateFormat(buffer: Buffer) {
  if (buffer.subarray(0, 2).equals(Buffer.from('BM'))) return 'bmp';
  if (buffer.subarray(0, 4).equals(Buffer.from([0, 0, 1, 0]))) return 'ico';
  if (buffer.toString('ascii', 0, 4) === '8BPS') return 'psd';
  if (buffer.subarray(0, 12).equals(Buffer.from('0000000c6a5020200d0a870a', 'hex'))) return 'jp2';
  if (buffer.length >= 16 && buffer.toString('ascii', 4, 8) === 'ftyp') {
    const end = Math.min(buffer.readUInt32BE(0), buffer.length, 128);
    if (heifBrands.has(buffer.toString('ascii', 8, 12))) return 'heic';
    for (let offset = 16; offset + 4 <= end; offset += 4) {
      if (heifBrands.has(buffer.toString('ascii', offset, offset + 4))) return 'heic';
    }
  }
}

async function decodeAlternate(
  buffer: Buffer,
  format: NonNullable<ReturnType<typeof alternateFormat>>,
  { width: maxWidth, height: maxHeight, limitInputPixels }: ImageOutput,
) {
  const dir = await mkdtemp(join(tmpdir(), 'csit-image-'));
  try {
    const source = join(dir, `input.${format}`);
    const output = join(dir, 'output.png');
    await writeFile(source, buffer, { mode: 0o600 });
    if (process.platform === 'darwin') {
      const { stdout } = await run('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', source], commandOptions);
      const width = Number(/pixelWidth:\s*(\d+)/.exec(stdout)?.[1]);
      const height = Number(/pixelHeight:\s*(\d+)/.exec(stdout)?.[1]);
      checkDimensions(width, height, limitInputPixels);
      await run('sips', ['-Z', String(Math.max(maxWidth, maxHeight)), '-s', 'format', 'png', source, '--out', output], commandOptions);
    } else {
      // The coder and path are derived from the detected format and a private temporary file.
      const input = `${format.toUpperCase()}:${source}[0]`;
      const limits = ['-limit', 'memory', '128MiB', '-limit', 'map', '256MiB', '-limit', 'disk', '0', '-limit', 'thread', '1'];
      const { stdout } = await run('convert', [...limits, '-ping', input, '-format', '%w %h', 'info:'], commandOptions);
      const [width, height] = stdout.trim().split(/\s+/).map(Number);
      checkDimensions(width, height, limitInputPixels);
      await run('convert', [...limits, input, '-auto-orient', '-resize', `${maxWidth}x${maxHeight}>`, output], commandOptions);
    }
    return await readFile(output);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Decode by content and store a single raster frame without source metadata. */
export async function normalizeUploadedImage(buffer: Buffer, options: ImageOutput) {
  const encode = (input: Buffer) => {
    const image = sharp(input, { failOn: 'error', limitInputPixels: options.limitInputPixels, pages: 1 })
      .rotate()
      .resize(options.width, options.height, { fit: 'inside', withoutEnlargement: true });
    return (options.format === 'png' ? image.png() : image.webp({ quality: options.quality })).toBuffer();
  };

  try {
    return Uint8Array.from(await encode(buffer));
  } catch (error) {
    if (error instanceof Error && error.message.includes('exceeds pixel limit')) {
      throw new ImagePixelLimitError();
    }
    const format = alternateFormat(buffer);
    if (!format) throw error;
    return Uint8Array.from(await encode(await decodeAlternate(buffer, format, options)));
  }
}
