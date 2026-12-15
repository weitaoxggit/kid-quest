#!/usr/bin/env node
/**
 * Process AI-generated 3D clay sprites using headless Chromium Canvas:
 * - Flood-fill chroma-key from image borders (protects interior green/pink areas!)
 * - Soft anti-aliased alpha edge + boundary color despill
 * - Auto-trim with padding + resize to target max dimension
 * - Extract circular wooden-rim HUD buttons from the reference clay mockup
 * - Build public/assets/v5/manifest.json
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ARTIFACT_DIR = process.argv[2] || 'C:\\Users\\Administrator\\.gemini\\antigravity\\brain\\478ffceb-5a7d-4b72-82bc-4489e3bcab21';
const CLAY_OUT = path.join(ROOT, 'public', 'assets', 'v5', 'clay');
const FLUENT_DIR = path.join(ROOT, 'public', 'assets', 'v5', 'fluent');
const MANIFEST_OUT = path.join(ROOT, 'public', 'assets', 'v5', 'manifest.json');

fs.mkdirSync(CLAY_OUT, { recursive: true });

const SPRITES = [
  { id: 'gulu_idle', file: 'gulu_idle_1797349795743.jpg', key: 'magenta', maxSize: 480 },
  { id: 'gulu_open', file: 'gulu_open_1797349835538.jpg', key: 'magenta', maxSize: 480 },
  { id: 'gulu_chew', file: 'gulu_chew_1797349845313.jpg', key: 'magenta', maxSize: 480 },
  { id: 'gulu_happy', file: 'gulu_happy_1797349864895.jpg', key: 'magenta', maxSize: 480 },
  { id: 'gulu_shake', file: 'gulu_shake_1797349874080.jpg', key: 'magenta', maxSize: 480 },
  { id: 'lv_feed', file: 'lv_feed_1797349836722.jpg', key: 'green', maxSize: 320 },
  { id: 'lv_train', file: 'lv_train_1797349857582.jpg', key: 'green', maxSize: 320 },
  { id: 'lv_hanzi', file: 'lv_hanzi_1797349879779.jpg', key: 'green', maxSize: 320 },
  { id: 'lv_count', file: 'lv_count_1797349891081.jpg', key: 'green', maxSize: 320 },
  { id: 'lv_shape', file: 'lv_shape_1797349907378.jpg', key: 'green', maxSize: 320 },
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

        // Chroma-key similarity metric: higher = closer to key background
        const keyScore = (idx) => {
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          if (key === 'magenta') {
            // Pure magenta: high R, high B, low G
            const rb = Math.min(r, b);
            const diff = rb - g;
            const balance = Math.abs(r - b);
            return diff - balance * 0.55;
          } else {
            // Pure neon green: high G, low R & B
            const rbMax = Math.max(r, b);
            return g - rbMax;
          }
        };

        // Step 1: BFS flood-fill from image borders to identify true background
        const bg = new Uint8Array(n); // 1 = background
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
        // Also seed enclosed interior holes (e.g. inside basket handles) with ultra-pure neon chroma key
        for (let p = 0; p < n; p++) {
          if (bg[p]) continue;
          const idx = p * 4;
          const r = d[idx], g = d[idx + 1], b = d[idx + 2];
          const isPureKey =
            key === 'green'
              ? g > 215 && g - Math.max(r, b) > 130
              : Math.min(r, b) > 215 && Math.min(r, b) - g > 135;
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
            // Slightly tighter threshold during flood to stop right at object edge
            if (keyScore(np * 4) > 38) {
              bg[np] = 1;
              q[tail++] = np;
            }
          }
        }

        // Step 2: Distance-1..2 edge band around background for smooth anti-aliased fringe & despill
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
          if (nd > 4) continue;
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

        // Apply alpha + boundary despill
        for (let p = 0; p < n; p++) {
          const idx = p * 4;
          if (bg[p]) {
            d[idx + 3] = 0;
            continue;
          }
          const dd = dist[p];
          if (dd <= 4) {
            const sc = keyScore(idx);
            // Soft feathering on very close boundary pixels with residual key color
            if (dd === 1) {
              if (sc > 15) {
                const a = Math.max(0, Math.min(255, Math.round(((42 - sc) / 27) * 255)));
                d[idx + 3] = a;
              } else {
                d[idx + 3] = 220;
              }
            } else if (dd === 2 && sc > 24) {
              d[idx + 3] = Math.max(80, Math.min(255, Math.round(((48 - sc) / 24) * 255)));
            }
            // Despill fringe pixels
            if (key === 'magenta') {
              const r = d[idx];
              const g = d[idx + 1];
              const b = d[idx + 2];
              const excess = Math.min(r, b) - g;
              if (excess > 8) {
                const damp = dd === 1 ? 0.85 : dd === 2 ? 0.6 : 0.35;
                d[idx] = Math.max(0, Math.round(r - excess * damp));
                d[idx + 2] = Math.max(0, Math.round(b - excess * damp));
              }
            } else {
              const r = d[idx];
              const g = d[idx + 1];
              const b = d[idx + 2];
              const rbMax = Math.max(r, b);
              const excess = g - rbMax;
              if (excess > 8) {
                const damp = dd === 1 ? 0.85 : dd === 2 ? 0.6 : 0.35;
                d[idx + 1] = Math.max(0, Math.round(g - excess * damp));
              }
            }
          }
        }

        ctx.putImageData(idata, 0, 0);

        // Compute tight bounding box of non-transparent pixels
        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;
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

        // For gulu_* poses, keep consistent bottom-center alignment with uniform crop box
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
    const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
    console.log(`Processed ${sp.id}.png (${kb} KB)`);
  }

  // Extract the 3 round wooden-rim HUD buttons from the reference clay mockup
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
      const idata = ctx.getImageData(0, 0, w, h);
      const d = idata.data;

      // Helper: find bounding box of non-sky pixels in a search ROI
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
            // Strictly match warm wooden rim / cream button pixels (excludes blue sky AND white clouds!)
            const isWarmWood = r > 140 && r - b > 36 && g - b > 14;
            if (isWarmWood) {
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
        octx.drawImage(
          c,
          cx - padR,
          cy - padR,
          padR * 2,
          padR * 2,
          0,
          0,
          outSize,
          outSize
        );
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

  // Synthesize matching clay pedestal icon for lv_slide using Fluent 3D playground_slide
  const slideFluent = path.join(FLUENT_DIR, 'prop_slide.png');
  if (fs.existsSync(slideFluent)) {
    const slideUrl = toDataUrl(slideFluent);
    const outB64 = await page.evaluate(async (url) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const s = 320;
      const c = document.createElement('canvas');
      c.width = s;
      c.height = s;
      const ctx = c.getContext('2d');

      // Draw warm clay wooden pedestal matching lv_feed..lv_shape
      ctx.save();
      // Base shadow & rim
      const drawEllipse = (cx, cy, rx, ry, fill) => {
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
      };
      const woodGrad = ctx.createLinearGradient(0, 175, 0, 290);
      woodGrad.addColorStop(0, '#D89A60');
      woodGrad.addColorStop(1, '#A96B38');
      drawEllipse(160, 232, 134, 66, woodGrad);

      const woodTop = ctx.createLinearGradient(0, 165, 0, 265);
      woodTop.addColorStop(0, '#E6AC72');
      woodTop.addColorStop(1, '#C5854D');
      drawEllipse(160, 218, 134, 62, woodTop);

      const creamGrad = ctx.createRadialGradient(140, 195, 10, 160, 212, 118);
      creamGrad.addColorStop(0, '#FFF8E8');
      creamGrad.addColorStop(1, '#E9D9B8');
      drawEllipse(160, 212, 114, 50, creamGrad);
      ctx.restore();

      // Draw soft contact shadow + 3D slide
      ctx.save();
      ctx.fillStyle = 'rgba(130, 88, 50, 0.22)';
      ctx.beginPath();
      ctx.ellipse(160, 218, 68, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(img, 58, 36, 204, 204);
      ctx.restore();
      return c.toDataURL('image/png').split(',')[1];
    }, slideUrl);
    const outPath = path.join(CLAY_OUT, 'lv_slide.png');
    fs.writeFileSync(outPath, Buffer.from(outB64, 'base64'));
    console.log(`Synthesized lv_slide.png (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
  }

  await browser.close();

  // Build manifest.json mapping asset alias -> path relative to public/
  const assets = {};
  for (const f of fs.readdirSync(CLAY_OUT).sort()) {
    if (!f.endsWith('.png') && !f.endsWith('.webp')) continue;
    const key = path.basename(f, path.extname(f));
    assets[key] = `assets/v5/clay/${f}`;
  }
  for (const f of fs.readdirSync(FLUENT_DIR).sort()) {
    if (!f.endsWith('.png') && !f.endsWith('.webp')) continue;
    const key = path.basename(f, path.extname(f));
    assets[key] = `assets/v5/fluent/${f}`;
  }

  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    assets,
  };
  fs.writeFileSync(MANIFEST_OUT, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`Wrote manifest with ${Object.keys(assets).length} assets -> ${MANIFEST_OUT}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
