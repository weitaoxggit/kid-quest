#!/usr/bin/env node
/**
 * Download curated Microsoft Fluent UI Emoji 3D PNGs (MIT License) for Kid-Quest v5
 * into public/assets/v5/fluent/ so the game runs 100% offline.
 *
 * Usage: node scripts/v5-fetch-fluent.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'v5', 'fluent');

const BASE_RAW =
  process.env.FLUENT_EMOJI_BASE ||
  'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets';

/** Curated MIT Fluent 3D assets (256x256 soft 3D clay-matching PNGs). */
export const FLUENT_V5_MAP = {
  // Tier 1 Feed Gulu foods (12 high-recognition items for 3–6 yrs)
  food_apple: 'Red%20apple/3D/red_apple_3d.png',
  food_banana: 'Banana/3D/banana_3d.png',
  food_orange: 'Tangerine/3D/tangerine_3d.png',
  food_strawberry: 'Strawberry/3D/strawberry_3d.png',
  food_watermelon: 'Watermelon/3D/watermelon_3d.png',
  food_grape: 'Grapes/3D/grapes_3d.png',
  food_peach: 'Peach/3D/peach_3d.png',
  food_carrot: 'Carrot/3D/carrot_3d.png',
  food_egg: 'Egg/3D/egg_3d.png',
  food_pear: 'Pear/3D/pear_3d.png',
  food_bread: 'Bread/3D/bread_3d.png',
  food_milk: 'Glass%20of%20milk/3D/glass_of_milk_3d.png',

  // Props & UI helpers
  prop_cookie: 'Cookie/3D/cookie_3d.png',
  prop_slide: 'Playground%20slide/3D/playground_slide_3d.png',
  prop_cloud: 'Cloud/3D/cloud_3d.png',
  prop_hand: 'Backhand%20index%20pointing%20up/Default/3D/backhand_index_pointing_up_3d_default.png',
  prop_speaker: 'Speaker%20high%20volume/3D/speaker_high_volume_3d.png',
  prop_fox: 'Fox/3D/fox_3d.png',
  prop_house: 'House/3D/house_3d.png',
  prop_book: 'Notebook%20with%20decorative%20cover/3D/notebook_with_decorative_cover_3d.png',
  prop_gear: 'Gear/3D/gear_3d.png',
  prop_lock_cloud: 'Sun%20behind%20cloud/3D/sun_behind_cloud_3d.png',

  // Stickers (12 collectible 3D stickers)
  sticker_star: 'Glowing%20star/3D/glowing_star_3d.png',
  sticker_rainbow: 'Rainbow/3D/rainbow_3d.png',
  sticker_panda: 'Panda/3D/panda_3d.png',
  sticker_unicorn: 'Unicorn/3D/unicorn_3d.png',
  sticker_butterfly: 'Butterfly/3D/butterfly_3d.png',
  sticker_sun: 'Sun%20with%20face/3D/sun_with_face_3d.png',
  sticker_cat: 'Cat%20face/3D/cat_face_3d.png',
  sticker_dog: 'Dog%20face/3D/dog_face_3d.png',
  sticker_duck: 'Duck/3D/duck_3d.png',
  sticker_rabbit: 'Rabbit%20face/3D/rabbit_face_3d.png',
  sticker_bear: 'Teddy%20bear/3D/teddy_bear_3d.png',
  sticker_rocket: 'Rocket/3D/rocket_3d.png',

  // M2 Hanzi Magic pictograph transformations & Pinyin Train picture clues
  hz_sun: 'Sun/3D/sun_3d.png',
  hz_moon: 'Crescent%20moon/3D/crescent_moon_3d.png',
  hz_mountain: 'Mountain/3D/mountain_3d.png',
  hz_water: 'Droplet/3D/droplet_3d.png',
  hz_fire: 'Fire/3D/fire_3d.png',
  hz_tree: 'Deciduous%20tree/3D/deciduous_tree_3d.png',
  hz_mouth: 'Mouth/3D/mouth_3d.png',
  hz_elephant: 'Elephant/3D/elephant_3d.png',
  hz_chick: 'Hatching%20chick/3D/hatching_chick_3d.png',
  hz_horse: 'Horse%20face/3D/horse_face_3d.png',
  hz_seedling: 'Seedling/3D/seedling_3d.png',
  hz_person: 'Smiling%20face/3D/smiling_face_3d.png',
  tr_drum: 'Drum/3D/drum_3d.png',
  tr_wave: 'Water%20wave/3D/water_wave_3d.png',
  tr_mushroom: 'Mushroom/3D/mushroom_3d.png',
  tr_flower: 'Hibiscus/3D/hibiscus_3d.png',
  tr_bell: 'Bell/3D/bell_3d.png',
  tr_music: 'Musical%20note/3D/musical_note_3d.png',
  prop_brush: 'Paintbrush/3D/paintbrush_3d.png',
  prop_mic: 'Studio%20microphone/3D/studio_microphone_3d.png',
};

fs.mkdirSync(OUT_DIR, { recursive: true });

async function fetchOne(id, relPath) {
  const dest = path.join(OUT_DIR, `${id}.png`);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 500) {
    return { id, status: 'cached' };
  }
  const url = `${BASE_RAW}/${relPath}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${id} (${url})`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  return { id, status: 'downloaded', bytes: buf.length };
}

async function main() {
  const entries = Object.entries(FLUENT_V5_MAP);
  const results = [];
  // Fetch in batches of 6
  for (let i = 0; i < entries.length; i += 6) {
    const batch = entries.slice(i, i + 6);
    const batchRes = await Promise.all(
      batch.map(([id, rel]) =>
        fetchOne(id, rel).catch((err) => ({ id, status: 'error', error: err.message }))
      )
    );
    results.push(...batchRes);
  }
  const failed = results.filter((r) => r.status === 'error');
  const ok = results.length - failed.length;
  console.log(`Fluent 3D sync complete: ${ok}/${results.length} OK`);
  if (failed.length) {
    console.error('Failed:', failed);
    process.exitCode = 1;
  }
}

main();
