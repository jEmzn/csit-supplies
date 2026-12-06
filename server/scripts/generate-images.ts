/**
 * Generates simple placeholder product images: static/materials/{code}.jpg
 * (the seed stores imageUrl = /static/materials/{code}.jpg). Run: npm run images:generate
 * The generated files are kept in the repo, so this only needs re-running if materials change.
 */
import { mkdirSync } from 'fs';
import { join } from 'path';
import sharp from 'sharp';
import { SEED_MATERIALS } from '../prisma/seed-data';

const OUT_DIR = join(__dirname, '..', 'static', 'materials');
const COLORS: Record<number, [string, string]> = {
  1: ['#1e6fd9', '#e8f1fd'], // stationery
  2: ['#2f9e44', '#ebf8ee'], // paper
  3: ['#e8590c', '#fff1e6'], // IT & electrical
  4: ['#7048e8', '#f1edfd'], // household
};

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function svgFor(
  code: string,
  name: string,
  model: string | null,
  unit: string,
  categoryId: number,
): string {
  const [fg, bg] = COLORS[categoryId] ?? ['#495057', '#f1f3f5'];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360">
  <rect width="480" height="360" fill="${bg}"/>
  <rect x="16" y="16" width="448" height="328" rx="24" fill="none" stroke="${fg}" stroke-width="4" stroke-dasharray="12 8"/>
  <circle cx="240" cy="120" r="56" fill="${fg}" opacity="0.15"/>
  <text x="240" y="138" text-anchor="middle" font-family="Noto Sans, DejaVu Sans, sans-serif" font-size="44" font-weight="700" fill="${fg}">${escapeXml(code)}</text>
  <text x="240" y="230" text-anchor="middle" font-family="Noto Sans Thai, Noto Sans, sans-serif" font-size="30" font-weight="600" fill="#212529">${escapeXml(name)}</text>
  <text x="240" y="276" text-anchor="middle" font-family="Noto Sans Thai, Noto Sans, sans-serif" font-size="22" fill="#495057">${escapeXml([model, `หน่วย: ${unit}`].filter(Boolean).join(' · '))}</text>
</svg>`;
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  for (const [, code, name, categoryId, model, unit] of SEED_MATERIALS) {
    const file = join(OUT_DIR, `${code}.jpg`);
    await sharp(Buffer.from(svgFor(code, name, model, unit, categoryId)))
      .jpeg({ quality: 85 })
      .toFile(file);
    console.log('wrote', file);
  }
}

void main();
