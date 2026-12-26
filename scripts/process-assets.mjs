import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

/**
 * Dum Darbar Sprite Asset Processor
 * - Removes pure flat white studio background via border-seeded flood fill
 *   (preserves interior whites such as rice, aprons, steam, and marble highlights!)
 * - Softly feathers 1px outer fringe and trims transparent padding
 * - Outputs crisp @2x WebP game sprites + hero backdrop into public/assets/
 */

const RAW_DIR = path.resolve('raw_assets');
const OUT_SPRITES = path.resolve('public/assets/sprites');
const OUT_BACKDROPS = path.resolve('public/assets/backdrops');

function isWhiteBg(r, g, b, threshold = 236, maxSpread = 22) {
  const spread = Math.max(r, g, b) - Math.min(r, g, b);
  return r >= threshold && g >= threshold && b >= threshold && spread <= maxSpread;
}

function isNearWhiteEdge(r, g, b) {
  const spread = Math.max(r, g, b) - Math.min(r, g, b);
  return r >= 218 && g >= 218 && b >= 218 && spread <= 28;
}

async function removeWhiteBackgroundFloodFill(inputPath, outputPath, maxSize = 512, clearPureInteriorHoles = false) {
  const { data, info } = await sharp(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const pushIfBg = (x, y) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    const p = idx * channels;
    if (isWhiteBg(data[p], data[p + 1], data[p + 2])) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    pushIfBg(0, y);
    pushIfBg(width - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const p = idx * channels;
    data[p + 3] = 0;

    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) pushIfBg(x - 1, y);
    if (x + 1 < width) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y + 1 < height) pushIfBg(x, y + 1);
  }

  // Optional pass for wheeled carts/buildings where wooden spokes trap pure #FFFFFF pockets
  if (clearPureInteriorHoles) {
    for (let i = 0; i < width * height; i++) {
      const p = i * channels;
      if (data[p + 3] === 0) continue;
      if (data[p] >= 249 && data[p + 1] >= 249 && data[p + 2] >= 249) {
        data[p + 3] = 0;
      }
    }
  }

  // Soft 1px alpha defringe on pixels bordering transparent background
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const p = idx * channels;
      if (data[p + 3] === 0) continue;
      const touchesBg =
        data[((y - 1) * width + x) * channels + 3] === 0 ||
        data[((y + 1) * width + x) * channels + 3] === 0 ||
        data[(y * width + x - 1) * channels + 3] === 0 ||
        data[(y * width + x + 1) * channels + 3] === 0;
      if (touchesBg && isNearWhiteEdge(data[p], data[p + 1], data[p + 2])) {
        data[p + 3] = Math.round(data[p + 3] * 0.28);
      }
    }
  }

  await sharp(data, { raw: { width, height, channels } })
    .trim({ threshold: 8 })
    .resize({ width: maxSize, height: maxSize, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 90, alphaQuality: 96 })
    .toFile(outputPath);
}

async function processBackdrop(inputPath, outputPath, maxWidth = 1920) {
  await sharp(inputPath)
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality: 86 })
    .toFile(outputPath);
}

async function main() {
  await fs.mkdir(OUT_SPRITES, { recursive: true });
  await fs.mkdir(OUT_BACKDROPS, { recursive: true });

  const entries = await fs.readdir(RAW_DIR);
  const manifest = { sprites: {}, backdrops: {} };

  for (const file of entries.sort()) {
    if (!/\.(png|jpg|jpeg|webp)$/i.test(file)) continue;
    const base = path.parse(file).name;
    const src = path.join(RAW_DIR, file);

    if (base.startsWith('bg_') || base.includes('hero') || base.includes('backdrop')) {
      const out = path.join(OUT_BACKDROPS, `${base}.webp`);
      await processBackdrop(src, out, 1920);
      manifest.backdrops[base] = `/assets/backdrops/${base}.webp`;
      console.log(`backdrop: ${base}.webp`);
    } else {
      const isBuilding = base.startsWith('shop_') || base.includes('palace') || base.includes('courtyard') || base.includes('cart');
      const maxSize = isBuilding ? 640 : 420;
      const out = path.join(OUT_SPRITES, `${base}.webp`);
      const isCartOrArch = base === 'shop_tier1_cart' || base === 'shop_tier5_palace';
      await removeWhiteBackgroundFloodFill(src, out, maxSize, isCartOrArch);
      manifest.sprites[base] = `/assets/sprites/${base}.webp`;
      console.log(`sprite:   ${base}.webp`);
    }
  }

  await fs.writeFile(
    path.resolve('public/assets/manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf8'
  );
  console.log(`\nDone! Processed ${Object.keys(manifest.sprites).length} sprites and ${Object.keys(manifest.backdrops).length} backdrops.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
