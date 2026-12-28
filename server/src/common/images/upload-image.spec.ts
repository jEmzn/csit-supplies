import sharp from 'sharp';
import { normalizeUploadedImage } from './upload-image';

const output = { width: 12, height: 12, limitInputPixels: 10_000, format: 'webp' } as const;
const source = () => sharp({ create: { width: 24, height: 12, channels: 3, background: '#395a76' } });

describe('uploaded image normalization', () => {
  it.each(['jpeg', 'png', 'webp', 'gif', 'avif', 'tiff'] as const)(
    'decodes %s from its bytes and produces the stored raster format',
    async (format) => {
      const buffer = await source().toFormat(format).toBuffer();
      const result = await normalizeUploadedImage(buffer, output);
      expect(await sharp(result).metadata()).toMatchObject({ format: 'webp', width: 12, height: 6 });
    },
  );

  it('renders SVG to PNG for signature storage', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="8"><rect width="16" height="8" /></svg>');
    const result = await normalizeUploadedImage(svg, { ...output, format: 'png' });
    expect(await sharp(result).metadata()).toMatchObject({ format: 'png', width: 12, height: 6 });
  });

  it('stores the first frame of an animated image', async () => {
    const pixels = Buffer.alloc(8 * 8 * 3 * 2);
    pixels.fill(255, 8 * 8 * 3);
    const gif = await sharp(pixels, { raw: { width: 8, height: 16, channels: 3, pageHeight: 8 } }).gif().toBuffer();
    expect((await sharp(gif).metadata()).pages).toBe(2);
    const result = await normalizeUploadedImage(gif, output);
    expect(await sharp(result).metadata()).toMatchObject({ format: 'webp', width: 8, height: 8 });
  });

  it('rejects non-images and images that exceed the pixel limit', async () => {
    await expect(normalizeUploadedImage(Buffer.from('not a picture'), output)).rejects.toThrow();
    await expect(normalizeUploadedImage(await source().png().toBuffer(), { ...output, limitInputPixels: 10 })).rejects.toThrow();
  });
});
