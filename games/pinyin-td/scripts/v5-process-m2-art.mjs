#!/usr/bin/env node
/**
 * Build M2 Studio-Cohesive 3D Clay Assets:
 * 1. Chroma-key studio `train_engine_clay` -> `train_engine.png`
 * 2. Craft 3 matching pastel clay train carriages (`train_car_blue/coral/mint.png`)
 *    reusing the exact real sculpted clay wheels & cream plaque from `train_engine.png`
 * 3. Composite 3 studio-matched 1920x1080 WebP backgrounds (`bg_train`, `bg_playground`, `bg_studio`)
 *    directly onto `bg_picnic_clay` so lighting, hills, trees, clouds & matte grain match M1 100%!
 * 4. Refresh `public/assets/v5/manifest.json`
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

function toDataUrl(filePath) {
  const ext = path.extname(filePath).slice(1).toLowerCase();
  const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
}

async function main() {
  const engineSrc = path.join(ARTIFACT_DIR, 'train_engine_clay_1797389744190.jpg');
  const picnicSrc = path.join(ARTIFACT_DIR, 'bg_picnic_clay_1797388001127.jpg');
  if (!fs.existsSync(engineSrc)) throw new Error(`Missing ${engineSrc}`);
  if (!fs.existsSync(picnicSrc)) throw new Error(`Missing ${picnicSrc}`);

  const engineUrl = toDataUrl(engineSrc);
  const picnicUrl = toDataUrl(picnicSrc);

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();

  const out = await page.evaluate(
    async ({ engineUrl, picnicUrl }) => {
      // Helper: chroma-key green background with flood-fill + despill
      async function cutGreen(dataUrl, maxSize) {
        const img = new Image();
        img.src = dataUrl;
        await img.decode();
        const w = img.naturalWidth, h = img.naturalHeight;
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const idata = ctx.getImageData(0, 0, w, h);
        const d = idata.data;
        const n = w * h;
        const keyScore = (idx) => d[idx + 1] - Math.max(d[idx], d[idx + 2]);

        const bg = new Uint8Array(n);
        const q = new Int32Array(n);
        let head = 0, tail = 0;
        const trySeed = (x, y) => {
          const p = y * w + x;
          if (!bg[p] && keyScore(p * 4) > 55) {
            bg[p] = 1;
            q[tail++] = p;
          }
        };
        for (let x = 0; x < w; x++) { trySeed(x, 0); trySeed(x, h - 1); }
        for (let y = 0; y < h; y++) { trySeed(0, y); trySeed(w - 1, y); }
        for (let p = 0; p < n; p++) {
          if (bg[p]) continue;
          const idx = p * 4;
          if (d[idx + 1] > 210 && d[idx + 1] - Math.max(d[idx], d[idx + 2]) > 125) {
            bg[p] = 1;
            q[tail++] = p;
          }
        }
        while (head < tail) {
          const p = q[head++];
          const x = p % w, y = (p - x) / w;
          for (const np of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
            if (np >= 0 && !bg[np] && keyScore(np * 4) > 36) {
              bg[np] = 1;
              q[tail++] = np;
            }
          }
        }
        const dist = new Uint8Array(n);
        dist.fill(255);
        let eh = 0, et = 0;
        for (let p = 0; p < n; p++) if (bg[p]) { dist[p] = 0; q[et++] = p; }
        while (eh < et) {
          const p = q[eh++];
          const nd = dist[p] + 1;
          if (nd > 5) continue;
          const x = p % w, y = (p - x) / w;
          for (const np of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
            if (np >= 0 && dist[np] > nd) { dist[np] = nd; q[et++] = np; }
          }
        }
        for (let p = 0; p < n; p++) {
          const idx = p * 4;
          if (bg[p]) { d[idx + 3] = 0; continue; }
          const dd = dist[p];
          if (dd <= 5) {
            const sc = keyScore(idx);
            if (dd === 1) d[idx + 3] = sc > 12 ? Math.max(0, Math.min(255, Math.round(((40 - sc) / 28) * 255))) : 220;
            else if (dd === 2 && sc > 20) d[idx + 3] = Math.max(70, Math.min(255, Math.round(((44 - sc) / 24) * 255)));
            const excess = d[idx + 1] - Math.max(d[idx], d[idx + 2]);
            if (excess > 6) {
              const damp = dd === 1 ? 0.92 : dd === 2 ? 0.72 : dd === 3 ? 0.48 : 0.25;
              d[idx + 1] = Math.max(0, Math.round(d[idx + 1] - excess * damp));
            }
          }
        }
        ctx.putImageData(idata, 0, 0);
        let minX = w, minY = h, maxX = 0, maxY = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (d[(y * w + x) * 4 + 3] > 20) {
              if (x < minX) minX = x; if (y < minY) minY = y;
              if (x > maxX) maxX = x; if (y > maxY) maxY = y;
            }
          }
        }
        const pad = 12;
        const cw = maxX - minX + 1 + pad * 2;
        const ch = maxY - minY + 1 + pad * 2;
        const sx = Math.max(0, minX - pad), sy = Math.max(0, minY - pad);
        const scale = Math.min(1, maxSize / Math.max(cw, ch));
        const outW = Math.round(cw * scale), outH = Math.round(ch * scale);
        const outC = document.createElement('canvas');
        outC.width = outW; outC.height = outH;
        const octx = outC.getContext('2d');
        octx.imageSmoothingEnabled = true;
        octx.imageSmoothingQuality = 'high';
        octx.drawImage(c, sx, sy, cw, ch, 0, 0, outW, outH);
        return outC;
      }

      function addClayGrain(ctx, w, h, amount = 4) {
        const img = ctx.getImageData(0, 0, w, h);
        const d = img.data;
        let seed = 4242;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue;
          seed = (seed * 1664525 + 1013904223) | 0;
          const n = (((seed >>> 24) & 255) / 255 - 0.5) * amount;
          d[i] = Math.max(0, Math.min(255, d[i] + n));
          d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
          d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
        }
        ctx.putImageData(img, 0, 0);
      }

      // 1. Cut studio train engine
      const engineCanvas = await cutGreen(engineUrl, 520);

      // 2. Build 3 studio-matched pastel clay carriages reusing the engine's real clay wheels & cream plaque!
      function makeCarriage(bodyLight, bodyMid, bodyDark, roofLight, roofDark) {
        const w = 380, h = 290;
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d');

        // Brass left coupling ring (connects straight onto locomotive's brass hook!)
        ctx.save();
        ctx.strokeStyle = '#9E7428';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(46, 206);
        ctx.lineTo(18, 206);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(20, 206, 13, 0, Math.PI * 2);
        ctx.strokeStyle = '#D5A74A';
        ctx.lineWidth = 9;
        ctx.stroke();
        ctx.restore();

        // Sculpted clay carriage body (chunky rounded matte polymer block)
        ctx.save();
        const bg = ctx.createLinearGradient(0, 56, 0, 224);
        bg.addColorStop(0, bodyLight);
        bg.addColorStop(0.55, bodyMid);
        bg.addColorStop(1, bodyDark);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(50, 62, 290, 152, 34);
        ctx.fill();
        // Top soft clay specular edge
        ctx.strokeStyle = 'rgba(255,255,255,0.34)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.roundRect(54, 66, 282, 144, 30);
        ctx.stroke();
        ctx.restore();

        // Plump clay roof cap (matching the engine's yellow cab roof!)
        ctx.save();
        const rg = ctx.createLinearGradient(0, 24, 0, 82);
        rg.addColorStop(0, roofLight);
        rg.addColorStop(1, roofDark);
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.roundRect(38, 28, 314, 52, 24);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath();
        ctx.roundRect(54, 34, 282, 16, 8);
        ctx.fill();
        ctx.restore();

        // Warm clay blue chassis beam (matches engine chassis!)
        ctx.save();
        const cg = ctx.createLinearGradient(0, 186, 0, 232);
        cg.addColorStop(0, '#5FA8E4');
        cg.addColorStop(1, '#3273B0');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.roundRect(40, 190, 310, 42, 18);
        ctx.fill();
        ctx.restore();

        // Stamp REAL sculpted clay cream plaque directly from engineCanvas for 100% authentic clay texture!
        const ew = engineCanvas.width, eh = engineCanvas.height;
        ctx.save();
        ctx.shadowColor = 'rgba(40, 24, 12, 0.22)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 5;
        // Plaque region on trimmed engineCanvas: roughly x=24%..52%, y=36%..66%
        const px = ew * 0.25, py = eh * 0.37, pw = ew * 0.27, ph = eh * 0.27;
        ctx.beginPath();
        ctx.roundRect(102, 92, 186, 92, 24);
        ctx.fillStyle = '#F7EFE0';
        ctx.fill();
        ctx.clip();
        ctx.drawImage(engineCanvas, px, py, pw, ph, 94, 86, 202, 104);
        ctx.restore();

        // Stamp 2 REAL sculpted blue-and-yellow clay wheels cleanly from engineCanvas (tightened clip excludes body corner!)
        const wx = ew * 0.184, wy = eh * 0.722, ww = ew * 0.172, wh = eh * 0.258;
        const drawWheel = (dx) => {
          ctx.save();
          ctx.beginPath();
          ctx.arc(dx + 42, 234, 39, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(engineCanvas, wx, wy, ww, wh, dx, 192, 84, 84);
          ctx.restore();
        };
        drawWheel(84);
        drawWheel(222);

        addClayGrain(ctx, w, h, 3);
        return c.toDataURL('image/png').split(',')[1];
      }

      const train_car_blue = makeCarriage('#74C5F7', '#4B9FE0', '#2E77BA', '#FFE27A', '#E6B23A');
      const train_car_coral = makeCarriage('#FF9E8A', '#F0715E', '#C94E3E', '#FFF0A8', '#E8BD46');
      const train_car_mint = makeCarriage('#7EE0A8', '#52BD82', '#349461', '#FFE27A', '#E6B23A');

      // 3. Load authentic studio bg_picnic_clay as shared lighting/sky/hills/trees foundation!
      const picnicImg = new Image();
      picnicImg.src = picnicUrl;
      await picnicImg.decode();

      function makeCleanMeadowBase() {
        const w = 1920, h = 1080;
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        const scale = Math.max(w / picnicImg.naturalWidth, h / picnicImg.naturalHeight);
        const dw = picnicImg.naturalWidth * scale, dh = picnicImg.naturalHeight * scale;
        ctx.drawImage(picnicImg, (w - dw) / 2, (h - dh) / 2, dw, dh);

        // Seamless Photoshop-style horizontal row-by-row meadow inpainting over blanket & wooden tray!
        // Samples real studio grass pixels just outside left & right of the blanket/tray and smoothly feathers edges.
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;

        // Pure pebble-free smooth grass tone matching studio bg_picnic_clay's sunlit meadow vertically (zero horizontal streaks!)
        // Blanket occupies y=590..775 (x=465..1455); Wooden tray occupies y=810..1050 (x=440..1480)
        for (let y = 582; y < h; y++) {
          const leftEdge = y < 790 ? 455 : 430;
          const rightEdge = y < 790 ? 1465 : 1490;
          const v = (y - 582) / (h - 582);
          // Exact studio clay grass RGB gradient sampled from pebble-free meadow of bg_picnic_clay
          const baseR = 190 + (152 - 190) * v;
          const baseG = 216 + (192 - 216) * v;
          const baseB = 132 + (90 - 132) * v;

          const vAlpha = y < 626 ? (y - 582) / 44 : 1;
          const feather = 78;
          const xStart = leftEdge - feather;
          const xEnd = rightEdge + feather;

          for (let x = xStart; x <= xEnd; x++) {
            let hAlpha = 1;
            if (x < leftEdge) hAlpha = (x - xStart) / feather;
            else if (x > rightEdge) hAlpha = (xEnd - x) / feather;
            const a = Math.max(0, Math.min(1, vAlpha * hAlpha));
            if (a <= 0) continue;

            const t = (x - xStart) / (xEnd - xStart);
            const sunLift = Math.sin(t * Math.PI) * 7 * (1 - v * 0.45);
            const nr = baseR + sunLift;
            const ng = baseG + sunLift;
            const nb = baseB + sunLift * 0.4;

            const idx = (y * w + x) * 4;
            d[idx] = Math.round(d[idx] * (1 - a) + nr * a);
            d[idx + 1] = Math.round(d[idx + 1] * (1 - a) + ng * a);
            d[idx + 2] = Math.round(d[idx + 2] * (1 - a) + nb * a);
          }
        }
        ctx.putImageData(imgData, 0, 0);
        return c;
      }

      // 3a. bg_train.webp: Studio clay meadow + sculpted gravel bed & wooden railway track at y=740
      function renderTrainBg() {
        const c = makeCleanMeadowBase();
        const ctx = c.getContext('2d');
        const yTrack = 742;

        // Warm clay pebble-gravel embankment running full width
        const grav = ctx.createLinearGradient(0, yTrack - 28, 0, yTrack + 76);
        grav.addColorStop(0, '#DFCAA0');
        grav.addColorStop(0.45, '#CEB588');
        grav.addColorStop(1, '#AE9264');
        ctx.fillStyle = grav;
        ctx.beginPath();
        ctx.rect(0, yTrack - 20, 1920, 84);
        ctx.fill();

        // Top & bottom grass-edge bevel
        ctx.fillStyle = 'rgba(72, 114, 40, 0.25)';
        ctx.fillRect(0, yTrack + 60, 1920, 12);

        // Sculpted caramel-wood clay railway ties spaced cleanly
        for (let x = 20; x < 1940; x += 78) {
          // Tie shadow
          ctx.fillStyle = 'rgba(92, 62, 34, 0.32)';
          ctx.beginPath();
          ctx.roundRect(x - 10, yTrack - 10, 40, 64, 10);
          ctx.fill();
          // Tie wood block
          const tg = ctx.createLinearGradient(x, yTrack - 14, x + 28, yTrack + 48);
          tg.addColorStop(0, '#C68A52');
          tg.addColorStop(0.55, '#A66D3C');
          tg.addColorStop(1, '#845128');
          ctx.fillStyle = tg;
          ctx.beginPath();
          ctx.roundRect(x - 12, yTrack - 16, 36, 62, 10);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 232, 196, 0.32)';
          ctx.beginPath();
          ctx.roundRect(x - 8, yTrack - 13, 28, 10, 5);
          ctx.fill();
        }

        // Two chunky sculpted clay-steel rails (top rail & front rail)
        const drawRail = (ry, thickness) => {
          ctx.fillStyle = 'rgba(65, 50, 36, 0.35)';
          ctx.fillRect(0, ry + thickness - 2, 1920, 6);
          const rg = ctx.createLinearGradient(0, ry, 0, ry + thickness);
          rg.addColorStop(0, '#EEF4F9');
          rg.addColorStop(0.45, '#BAC8D4');
          rg.addColorStop(1, '#8494A3');
          ctx.fillStyle = rg;
          ctx.fillRect(0, ry, 1920, thickness);
        };
        drawRail(yTrack - 10, 14);
        drawRail(yTrack + 26, 17);

        // Warm wooden station siding shelf centered cleanly below the railway track (holds 2–3 vowel carriages!)
        ctx.save();
        const sx = 430, sy = 834, sw = 1060, sh = 178;
        ctx.fillStyle = 'rgba(56, 86, 30, 0.28)';
        ctx.beginPath();
        ctx.roundRect(sx + 6, sy + 20, sw, sh, 52);
        ctx.fill();
        const plat = ctx.createLinearGradient(0, sy, 0, sy + sh);
        plat.addColorStop(0, '#E3A96E');
        plat.addColorStop(0.55, '#C48349');
        plat.addColorStop(1, '#995E2E');
        ctx.fillStyle = plat;
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, 48);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 238, 210, 0.45)';
        ctx.lineWidth = 5;
        ctx.stroke();
        const inner = ctx.createLinearGradient(0, sy + 22, 0, sy + sh - 22);
        inner.addColorStop(0, '#EFE0C4');
        inner.addColorStop(0.25, '#FFF8EA');
        inner.addColorStop(1, '#F6E8CC');
        ctx.fillStyle = inner;
        ctx.beginPath();
        ctx.roundRect(sx + 24, sy + 22, sw - 48, sh - 44, 34);
        ctx.fill();
        ctx.restore();

        addClayGrain(ctx, 1920, 1080, 3);
        return c.toDataURL('image/webp', 0.9).split(',')[1];
      }

      // 3b. bg_playground.webp: Studio clay sunlit park + cozy golden clay sandbox landing pad!
      function renderPlaygroundBg() {
        const c = makeCleanMeadowBase();
        const ctx = c.getContext('2d');

        // Soft warm oval clay sandbox cushion on lower-right where Doudou lands from the slide!
        ctx.save();
        ctx.fillStyle = 'rgba(62, 102, 36, 0.24)';
        ctx.beginPath();
        ctx.ellipse(1345, 888, 290, 92, 0, 0, Math.PI * 2);
        ctx.fill();

        const rim = ctx.createLinearGradient(0, 780, 0, 965);
        rim.addColorStop(0, '#E3A76B');
        rim.addColorStop(1, '#AD713D');
        ctx.fillStyle = rim;
        ctx.beginPath();
        ctx.ellipse(1340, 872, 286, 86, 0, 0, Math.PI * 2);
        ctx.fill();

        const sand = ctx.createRadialGradient(1310, 850, 20, 1340, 870, 260);
        sand.addColorStop(0, '#FFF4D6');
        sand.addColorStop(0.75, '#F5DFB0');
        sand.addColorStop(1, '#E0C28A');
        ctx.fillStyle = sand;
        ctx.beginPath();
        ctx.ellipse(1340, 868, 252, 68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        addClayGrain(ctx, 1920, 1080, 3);
        return c.toDataURL('image/webp', 0.9).split(',')[1];
      }

      // 3c. bg_studio.webp: Gently sunlit blurred clay garden behind a chunky 3D wood-frame magic drawing board!
      function renderStudioBg() {
        const w = 1920, h = 1080;
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d');

        // Softly bokeh-blurred authentic studio clay garden backdrop!
        const base = makeCleanMeadowBase();
        ctx.save();
        ctx.filter = 'blur(8px) brightness(1.03)';
        ctx.drawImage(base, -18, -18, w + 36, h + 36);
        ctx.restore();

        // Warm sculpted wooden artist desk surface along bottom
        const desk = ctx.createLinearGradient(0, 845, 0, 1080);
        desk.addColorStop(0, '#DE9E62');
        desk.addColorStop(0.45, '#C48147');
        desk.addColorStop(1, '#9A5E2E');
        ctx.fillStyle = desk;
        ctx.beginPath();
        ctx.moveTo(0, 880);
        ctx.quadraticCurveTo(960, 840, 1920, 880);
        ctx.lineTo(1920, 1080);
        ctx.lineTo(0, 1080);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 236, 204, 0.45)';
        ctx.lineWidth = 8;
        ctx.stroke();

        // Chunky rounded 3D clay wooden drawing board centered nicely (board inner square: x=620..1300, y=220..900 -> 680x680!)
        const bx = 584, by = 188, bw = 752, bh = 752;
        ctx.save();
        // Board drop shadow on desk
        ctx.fillStyle = 'rgba(56, 36, 16, 0.28)';
        ctx.beginPath();
        ctx.roundRect(bx + 12, by + 26, bw, bh, 58);
        ctx.fill();

        // Outer carved caramel-wood clay frame
        const frame = ctx.createLinearGradient(bx, by, bx, by + bh);
        frame.addColorStop(0, '#E8B077');
        frame.addColorStop(0.5, '#C98A52');
        frame.addColorStop(1, '#9E6230');
        ctx.fillStyle = frame;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 54);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 240, 212, 0.55)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.roundRect(bx + 5, by + 5, bw - 10, bh - 10, 50);
        ctx.stroke();

        // Warm cream rice-paper writing canvas (672x672 centered at 960, 564)
        const ix = bx + 40, iy = by + 40, iw = bw - 80, ih = bh - 80;
        const paper = ctx.createRadialGradient(960, 520, 60, 960, 564, 480);
        paper.addColorStop(0, '#FFFDF7');
        paper.addColorStop(0.8, '#FFF7E6');
        paper.addColorStop(1, '#F3E4C6');
        ctx.fillStyle = paper;
        ctx.beginPath();
        ctx.roundRect(ix, iy, iw, ih, 36);
        ctx.fill();

        // Subtle warm classical 米-grid dashed guidelines for Hanzi balance!
        ctx.save();
        ctx.strokeStyle = 'rgba(216, 178, 128, 0.45)';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 14]);
        const cx = ix + iw / 2, cy = iy + ih / 2;
        ctx.beginPath();
        ctx.moveTo(ix + 24, cy); ctx.lineTo(ix + iw - 24, cy);
        ctx.moveTo(cx, iy + 24); ctx.lineTo(cx, iy + ih - 24);
        ctx.moveTo(ix + 36, iy + 36); ctx.lineTo(ix + iw - 36, iy + ih - 36);
        ctx.moveTo(ix + iw - 36, iy + 36); ctx.lineTo(ix + 36, iy + ih - 36);
        ctx.stroke();
        ctx.restore();

        // Soft inner bevel shadow
        ctx.strokeStyle = 'rgba(148, 98, 52, 0.26)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.roundRect(ix, iy, iw, ih, 36);
        ctx.stroke();
        ctx.restore();

        addClayGrain(ctx, w, h, 3);
        return c.toDataURL('image/webp', 0.9).split(',')[1];
      }

      return {
        train_engine: engineCanvas.toDataURL('image/png').split(',')[1],
        train_car_blue,
        train_car_coral,
        train_car_mint,
        bg_train: renderTrainBg(),
        bg_playground: renderPlaygroundBg(),
        bg_studio: renderStudioBg(),
      };
    },
    { engineUrl, picnicUrl }
  );

  for (const [id, b64] of Object.entries(out)) {
    const ext = id.startsWith('bg_') ? 'webp' : 'png';
    const dest = path.join(CLAY_OUT, `${id}.${ext}`);
    fs.writeFileSync(dest, Buffer.from(b64, 'base64'));
    console.log(`Built ${id}.${ext} (${(fs.statSync(dest).size / 1024).toFixed(1)} KB)`);
  }

  await browser.close();

  // Refresh manifest.json cleanly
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
  console.log(`Updated manifest.json (${Object.keys(assets).length} assets)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
