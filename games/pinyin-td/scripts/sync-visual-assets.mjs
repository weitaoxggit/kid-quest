#!/usr/bin/env node
/**
 * Sync optional offline high-resolution 3D illustrations (Microsoft Fluent UI Emoji, MIT)
 * into public/assets/v3/icons/ and generate a local manifest.
 *
 * Runtime never requires network access: Artwork.ts uses synced local PNGs when present
 * and seamlessly falls back to bundled paper-craft thick-outline vector SVGs.
 *
 * Usage:
 *   node scripts/sync-visual-assets.mjs          # download missing Fluent 3D PNGs
 *   node scripts/sync-visual-assets.mjs --check  # verify local manifest without network
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'v3', 'icons');
const MANIFEST_FILE = path.join(ROOT, 'public', 'assets', 'v3', 'icons-manifest.json');

const BASE_RAW =
  process.env.FLUENT_EMOJI_BASE ||
  'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets';

/** Map Kid-Quest artwork IDs -> Fluent UI Emoji 3D asset relative paths (MIT). */
const FLUENT_MAP = {
  apple: 'Red%20apple/3D/red_apple_3d.png',
  banana: 'Banana/3D/banana_3d.png',
  orange: 'Tangerine/3D/tangerine_3d.png',
  strawberry: 'Strawberry/3D/strawberry_3d.png',
  watermelon: 'Watermelon/3D/watermelon_3d.png',
  grape: 'Grapes/3D/grapes_3d.png',
  peach: 'Peach/3D/peach_3d.png',
  egg: 'Egg/3D/egg_3d.png',
  cat: 'Cat%20face/3D/cat_face_3d.png',
  dog: 'Dog%20face/3D/dog_face_3d.png',
  duck: 'Duck/3D/duck_3d.png',
  frog: 'Frog/3D/frog_3d.png',
  pig: 'Pig%20face/3D/pig_face_3d.png',
  bear: 'Bear/3D/bear_3d.png',
  rabbit: 'Rabbit%20face/3D/rabbit_face_3d.png',
  fish: 'Tropical%20fish/3D/tropical_fish_3d.png',
  goose: 'Swan/3D/swan_3d.png',
  sun: 'Sun/3D/sun_3d.png',
  moon: 'Crescent%20moon/3D/crescent_moon_3d.png',
  star: 'Star/3D/star_3d.png',
  water: 'Droplet/3D/droplet_3d.png',
  wave: 'Water%20wave/3D/water_wave_3d.png',
  fire: 'Fire/3D/fire_3d.png',
  mountain: 'Snow-capped%20mountain/3D/snow-capped_mountain_3d.png',
  tree: 'Deciduous%20tree/3D/deciduous_tree_3d.png',
  flower: 'Hibiscus/3D/hibiscus_3d.png',
  cloud: 'Cloud/3D/cloud_3d.png',
  rain: 'Cloud%20with%20rain/3D/cloud_with_rain_3d.png',
  car: 'Automobile/3D/automobile_3d.png',
  train: 'Locomotive/3D/locomotive_3d.png',
  rocket: 'Rocket/3D/rocket_3d.png',
  bus: 'Bus/3D/bus_3d.png',
  bed: 'Bed/3D/bed_3d.png',
  drum: 'Drum/3D/drum_3d.png',
  candy: 'Candy/3D/candy_3d.png',
  chest: 'Wrapped%20gift/3D/wrapped_gift_3d.png',
  trophy: 'Trophy/3D/trophy_3d.png',
};

const checkOnly = process.argv.includes('--check');

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const available = {};
  let downloaded = 0;
  let skipped = 0;
  let failed = 0;

  for (const [id, rel] of Object.entries(FLUENT_MAP)) {
    const dest = path.join(OUT_DIR, `${id}.png`);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 256) {
      available[id] = `assets/v3/icons/${id}.png`;
      skipped += 1;
      continue;
    }
    if (checkOnly) continue;

    const url = `${BASE_RAW}/${rel}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 256) throw new Error('Empty payload');
      fs.writeFileSync(dest, buf);
      available[id] = `assets/v3/icons/${id}.png`;
      downloaded += 1;
    } catch (err) {
      failed += 1;
      console.warn(`[sync-visual-assets] skipped ${id} (${err.message})`);
    }
  }

  fs.writeFileSync(
    MANIFEST_FILE,
    JSON.stringify(
      {
        license: 'MIT (Microsoft Fluent UI Emoji)',
        generatedAt: new Date().toISOString(),
        icons: available,
      },
      null,
      2
    ) + '\n',
    'utf8'
  );

  console.log(
    `[sync-visual-assets] done: ${downloaded} downloaded, ${skipped} cached, ${failed} fallback-to-svg (total ${Object.keys(available).length})`
  );
}

main().catch((err) => {
  console.error('[sync-visual-assets] fatal:', err);
  process.exit(1);
});
