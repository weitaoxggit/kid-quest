#!/usr/bin/env node
/**
 * Process ALL studio-rendered 3D clay sprites & backgrounds using headless Chromium Canvas:
 * - Flood-fill chroma-key from borders + enclosed interior pure-key holes (protects sage-green characters!)
 * - Anti-aliased soft edge feathering + boundary spill suppression (despill)
 * - Auto-trim with padding + crisp high-quality resize
 * - Encode 1920x1080 studio clay backgrounds as lightweight WebP (~120KB each)
 * - Extract circular wooden-rim HUD buttons cleanly from the reference mockup
 * - Rebuild public/assets/v5/manifest.json
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ARTIFACT_DIR =
  process.argv[2] ||
  'C:\\Users\\Administrator\\.gemini\\antigravity\\brain\\478ffceb-5a7d-4b72-82bc-4489e3bcab21';
const CLAY_OUT = path.join(ROOT, 'public', 'assets', 'v5', 'clay');
const FLUENT_DIR = path.join(ROOT, 'public', 'assets', 'v5', 'fluent');
const MANIFEST_OUT = path.join(ROOT, 'public', 'assets', 'v5', 'manifest.json');

fs.mkdirSync(CLAY_OUT, { recursive: true });

const SPRITES = [
  // Gulu 5 poses (magenta chroma-key)
  { id: 'gulu_idle', file: 'gulu_idle_1797349795743.jpg', key: 'magenta', maxSize: 480 },
  { id: 'gulu_open', file: 'gulu_open_1797349835538.jpg', key: 'magenta', maxSize: 480 },
  { id: 'gulu_chew', file: 'gulu_chew_1797349845313.jpg', key: 'magenta', maxSize: 480 },
  { id: 'gulu_happy', file: 'gulu_happy_1797349864895.jpg', key: 'magenta', maxSize: 480 },
  { id: 'gulu_shake', file: 'gulu_shake_1797349874080.jpg', key: 'magenta', maxSize: 480 },

  // Doudou 2 poses (green chroma-key)
  { id: 'doudou_clay', file: 'doudou_clay_idle_1797387959398.jpg', key: 'green', maxSize: 460 },
  { id: 'doudou_cheer', file: 'doudou_clay_cheer_1797387970893.jpg', key: 'green', maxSize: 460 },

  // All 6 studio clay level pedestals (green chroma-key)
  { id: 'lv_feed', file: 'lv_feed_1797349836722.jpg', key: 'green', maxSize: 320 },
  { id: 'lv_train', file: 'lv_train_1797349857582.jpg', key: 'green', maxSize: 320 },
  { id: 'lv_slide', file: 'lv_slide_clay_1797388022528.jpg', key: 'green', maxSize: 320 },
  { id: 'lv_hanzi', file: 'lv_hanzi_1797349879779.jpg', key: 'green', maxSize: 320 },
  { id: 'lv_count', file: 'lv_count_1797349891081.jpg', key: 'green', maxSize: 320 },
  { id: 'lv_shape', file: 'lv_shape_1797349907378.jpg', key: 'green', maxSize: 320 },

  // Studio clay props & reward replay button
  { id: 'prop_cookie_blank', file: 'cookie_clay_1797388038480.jpg', key: 'green', maxSize: 300 },
  { id: 'prop_hand_clay', file: 'hand_clay_1797388049680.jpg', key: 'green', maxSize: 240 },
  { id: 'prop_bubble', file: 'bubble_clay_v2_1797388255195.jpg', key: 'green', maxSize: 400 },
  { id: 'prop_fog_cloud', file: 'cloud_clay_v2_1797388265729.jpg', key: 'green', maxSize: 380 },
  { id: 'btn_replay', file: 'btn_replay_clay_1797388062190.jpg', key: 'magenta', maxSize: 220 },
];

const BACKGROUNDS = [
  { id: 'bg_map', file: 'bg_map_clay_1797387959804.jpg', width: 1920, height: 1080 },
  { id: 'bg_picnic', file: 'bg_picnic_clay_1797388001127.jpg', width: 1920, height: 1080 },
];

const MOCKUP_FILE = 'kid_quest_home_ui_mockup_1797349461918.jpg';

function toDataUrl(filePath) {
  const ext = path.extname(filePath).slice(1).toLowerCase();
  const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
}

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();

  // 1. Chroma-key & trim all 18 studio 3D clay sprites
  for (const sp of SPRITES) {
    const srcPath = path.join(ARTIFACT_DIR, sp.file);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Missing source sprite: ${srcPath}`);
    }
    const dataUrl = toDataUrl(srcPath);
    const outB64 = await page.evaluate(
      async ({ dataUrl, key, maxSize }) => {
        const img = new Image();
        img.src = dataUrl;
        await img.decode();
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const idata = ctx.getImageData(0, 0, w, h);
        const d = idata.data;
        const n = w * h;

        const keyScore = (idx) => {
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          if (key === 'magenta') {
            const rb = Math.min(r, b);
            const diff = rb - g;
            const balance = Math.abs(r - b);
            return diff - balance * 0.55;
          } else {
            return g - Math.max(r, b);
          }
        };

        // BFS flood-fill from outer borders + enclosed pure-key holes (e.g. handles / ladder rungs)
        const bg = new Uint8Array(n);
        const q = new Int32Array(n);
        let head = 0;
        let tail = 0;
        const trySeed = (x, y) => {
          const p = y * w + x;
          if (bg[p]) return;
          if (keyScore(p * 4) > 55) {
            bg[p] = 1;
            q[tail++] = p;
          }
        };
        for (let x = 0; x < w; x++) {
          trySeed(x, 0);
          trySeed(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          trySeed(0, y);
          trySeed(w - 1, y);
        }
        for (let p = 0; p < n; p++) {
          if (bg[p]) continue;
          const idx = p * 4;
          const r = d[idx], g = d[idx + 1], b = d[idx + 2];
          const isPureKey =
            key === 'green'
              ? g > 210 && g - Math.max(r, b) > 125
              : Math.min(r, b) > 210 && Math.min(r, b) - g > 130;
          if (isPureKey) {
            bg[p] = 1;
            q[tail++] = p;
          }
        }

        while (head < tail) {
          const p = q[head++];
          const x = p % w;
          const y = (p - x) / w;
          const neighbors = [
            x > 0 ? p - 1 : -1,
            x < w - 1 ? p + 1 : -1,
            y > 0 ? p - w : -1,
            y < h - 1 ? p + w : -1,
          ];
          for (const np of neighbors) {
            if (np < 0 || bg[np]) continue;
            if (keyScore(np * 4) > 36) {
              bg[np] = 1;
              q[tail++] = np;
            }
          }
        }

        // Edge distance band (1..5px) for smooth anti-aliased fringe & despill
        const dist = new Uint8Array(n);
        dist.fill(255);
        let eHead = 0;
        let eTail = 0;
        for (let p = 0; p < n; p++) {
          if (bg[p]) {
            dist[p] = 0;
            q[eTail++] = p;
          }
        }
        while (eHead < eTail) {
          const p = q[eHead++];
          const nd = dist[p] + 1;
          if (nd > 5) continue;
          const x = p % w;
          const y = (p - x) / w;
          const neighbors = [
            x > 0 ? p - 1 : -1,
            x < w - 1 ? p + 1 : -1,
            y > 0 ? p - w : -1,
            y < h - 1 ? p + w : -1,
          ];
          for (const np of neighbors) {
            if (np < 0 || dist[np] <= nd) continue;
            dist[np] = nd;
            q[eTail++] = np;
          }
        }

        for (let p = 0; p < n; p++) {
          const idx = p * 4;
          if (bg[p]) {
            d[idx + 3] = 0;
            continue;
          }
          const dd = dist[p];
          if (dd <= 5) {
            const sc = keyScore(idx);
            if (dd === 1) {
              if (sc > 12) {
                d[idx + 3] = Math.max(0, Math.min(255, Math.round(((40 - sc) / 28) * 255)));
              } else {
                d[idx + 3] = 220;
              }
            } else if (dd === 2 && sc > 20) {
              d[idx + 3] = Math.max(70, Math.min(255, Math.round(((44 - sc) / 24) * 255)));
            }
            if (key === 'magenta') {
              const r = d[idx], g = d[idx + 1], b = d[idx + 2];
              const excess = Math.min(r, b) - g;
              if (excess > 6) {
                const damp = dd === 1 ? 0.92 : dd === 2 ? 0.72 : dd === 3 ? 0.48 : 0.25;
                d[idx] = Math.max(0, Math.round(r - excess * damp));
                d[idx + 2] = Math.max(0, Math.round(b - excess * damp));
              }
            } else {
              const r = d[idx], g = d[idx + 1], b = d[idx + 2];
              const excess = g - Math.max(r, b);
              if (excess > 6) {
                const damp = dd === 1 ? 0.92 : dd === 2 ? 0.72 : dd === 3 ? 0.48 : 0.25;
                d[idx + 1] = Math.max(0, Math.round(g - excess * damp));
              }
            }
          }
        }

        ctx.putImageData(idata, 0, 0);

        let minX = w, minY = h, maxX = 0, maxY = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (d[(y * w + x) * 4 + 3] > 20) {
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
            }
          }
        }
        const pad = 12;
        const cw = Math.max(1, maxX - minX + 1 + pad * 2);
        const ch = Math.max(1, maxY - minY + 1 + pad * 2);
        const sx = Math.max(0, minX - pad);
        const sy = Math.max(0, minY - pad);
        const scale = Math.min(1, maxSize / Math.max(cw, ch));
        const outW = Math.max(1, Math.round(cw * scale));
        const outH = Math.max(1, Math.round(ch * scale));

        const out = document.createElement('canvas');
        out.width = outW;
        out.height = outH;
        const octx = out.getContext('2d');
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(c, sx, sy, cw, ch, 0, 0, outW, outH);
        return out.toDataURL('image/png').split(',')[1];
      },
      { dataUrl, key: sp.key, maxSize: sp.maxSize }
    );
    const outPath = path.join(CLAY_OUT, `${sp.id}.png`);
    fs.writeFileSync(outPath, Buffer.from(outB64, 'base64'));
    console.log(`Processed ${sp.id}.png (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
  }

  // 2. Encode studio 16:9 clay backgrounds cleanly to 1920x1080 WebP (quality 0.90)
  for (const bg of BACKGROUNDS) {
    const srcPath = path.join(ARTIFACT_DIR, bg.file);
    if (!fs.existsSync(srcPath)) {
      throw new Error(`Missing studio background: ${srcPath}`);
    }
    const dataUrl = toDataUrl(srcPath);
    const b64 = await page.evaluate(
      async ({ dataUrl, width, height }) => {
        const img = new Image();
        img.src = dataUrl;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        // Cover-fit to exact 1920x1080 without distortion
        const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
        return c.toDataURL('image/webp', 0.9).split(',')[1];
      },
      { dataUrl, width: bg.width, height: bg.height }
    );
    const outPath = path.join(CLAY_OUT, `${bg.id}.webp`);
    fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
    console.log(`Encoded ${bg.id}.webp (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
  }

  // 3. Extract the 3 round wooden-rim HUD buttons cleanly from the reference clay mockup
  const mockupPath = path.join(ARTIFACT_DIR, MOCKUP_FILE);
  if (fs.existsSync(mockupPath)) {
    const mockupUrl = toDataUrl(mockupPath);
    const hudRegions = await page.evaluate(async (dataUrl) => {
      const img = new Image();
      img.src = dataUrl;
      await img.decode();
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, w, h).data;

      const extractCircle = (rx0, ry0, rx1, ry1, outSize) => {
        const x0 = Math.floor(rx0 * w);
        const y0 = Math.floor(ry0 * h);
        const x1 = Math.floor(rx1 * w);
        const y1 = Math.floor(ry1 * h);
        let minX = x1, maxX = x0, minY = y1, maxY = y0;
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const idx = (y * w + x) * 4;
            const r = d[idx], g = d[idx + 1], b = d[idx + 2];
            if (r > 140 && r - b > 36 && g - b > 14) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        const radius = Math.min(maxX - minX, maxY - minY) / 2 - 2;
        const out = document.createElement('canvas');
        out.width = outSize;
        out.height = outSize;
        const octx = out.getContext('2d');
        octx.save();
        octx.beginPath();
        octx.arc(outSize / 2, outSize / 2, outSize * 0.47, 0, Math.PI * 2);
        octx.closePath();
        octx.clip();
        const padR = radius / 0.96;
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(c, cx - padR, cy - padR, padR * 2, padR * 2, 0, 0, outSize, outSize);
        octx.restore();
        return out.toDataURL('image/png').split(',')[1];
      };

      return {
        btn_home: extractCircle(0.01, 0.02, 0.16, 0.27, 220),
        btn_book: extractCircle(0.77, 0.02, 0.90, 0.27, 220),
        btn_gear: extractCircle(0.90, 0.02, 0.99, 0.22, 180),
      };
    }, mockupUrl);

    for (const [id, b64] of Object.entries(hudRegions)) {
      const outPath = path.join(CLAY_OUT, `${id}.png`);
      fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
      console.log(`Extracted ${id}.png (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
    }
  }

  await browser.close();

  // 4. Rebuild manifest.json
  const assets = {};
  for (const f of fs.readdirSync(CLAY_OUT).sort()) {
    if (!f.endsWith('.png') && !f.endsWith('.webp')) continue;
    assets[path.basename(f, path.extname(f))] = `assets/v5/clay/${f}`;
  }
  for (const f of fs.readdirSync(FLUENT_DIR).sort()) {
    if (!f.endsWith('.png') && !f.endsWith('.webp')) continue;
    assets[path.basename(f, path.extname(f))] = `assets/v5/fluent/${f}`;
  }
  fs.writeFileSync(
    MANIFEST_OUT,
    JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), assets }, null, 2) + '\n',
    'utf8'
  );
  console.log(`Wrote manifest with ${Object.keys(assets).length} assets -> ${MANIFEST_OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
