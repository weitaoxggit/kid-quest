#!/usr/bin/env node
/**
 * Build M3 Studio-Cohesive 3D Clay Assets:
 * - bg_orchard.webp (1920x1080): studio clay meadow + lush big central orchard fruit tree
 * - bg_shapes.webp (1920x1080): soft sunlit studio garden + wooden build blueprint mat + lower tray
 * - prop_basket.png (380x260): chunky warm clay woven wicker fruit basket
 * - btn_hand.png & btn_mic.png (200x200): matching studio wooden-rim HUD buttons!
 * Updates public/assets/v5/manifest.json cleanly.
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
  const picnicSrc = path.join(ARTIFACT_DIR, 'bg_picnic_clay_1797388001127.jpg');
  const handSrc = path.join(CLAY_OUT, 'prop_hand_clay.png');
  const micSrc = path.join(FLUENT_DIR, 'prop_mic.png');
  const replaySrc = path.join(CLAY_OUT, 'btn_replay.png');

  const urls = {
    picnic: toDataUrl(picnicSrc),
    hand: toDataUrl(handSrc),
    mic: toDataUrl(micSrc),
    rimRef: toDataUrl(replaySrc),
  };

  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();

  const out = await page.evaluate(async (u) => {
    const load = async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      return img;
    };
    const [picnicImg, handImg, micImg, rimImg] = await Promise.all([
      load(u.picnic),
      load(u.hand),
      load(u.mic),
      load(u.rimRef),
    ]);

    function clayBall(ctx, cx, cy, rx, ry, c0, c1, c2) {
      ctx.save();
      const g = ctx.createRadialGradient(
        cx - rx * 0.3,
        cy - ry * 0.34,
        Math.min(rx, ry) * 0.08,
        cx,
        cy,
        Math.max(rx, ry) * 1.12
      );
      g.addColorStop(0, c0);
      g.addColorStop(0.55, c1);
      g.addColorStop(1, c2);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function addClayGrain(ctx, w, h, amount = 3.5) {
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      let seed = 8899;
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

      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      for (let y = 582; y < h; y++) {
        const leftEdge = y < 790 ? 455 : 430;
        const rightEdge = y < 790 ? 1465 : 1490;
        const v = (y - 582) / (h - 582);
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
          const idx = (y * w + x) * 4;
          d[idx] = Math.round(d[idx] * (1 - a) + (baseR + sunLift) * a);
          d[idx + 1] = Math.round(d[idx + 1] * (1 - a) + (baseG + sunLift) * a);
          d[idx + 2] = Math.round(d[idx + 2] * (1 - a) + (baseB + sunLift * 0.4) * a);
        }
      }
      ctx.putImageData(imgData, 0, 0);
      return c;
    }

    // 1. bg_orchard.webp: Studio clay meadow + big lush welcoming central clay fruit tree!
    function renderOrchardBg() {
      const c = makeCleanMeadowBase();
      const ctx = c.getContext('2d');

      // Soft feathered studio tree shadow on meadow
      ctx.save();
      ctx.filter = 'blur(10px)';
      ctx.fillStyle = 'rgba(60, 102, 34, 0.28)';
      ctx.beginPath();
      ctx.ellipse(960, 748, 305, 52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();

      // Sturdy sculpted clay tree trunk & flared roots
      const tg = ctx.createLinearGradient(860, 480, 1060, 740);
      tg.addColorStop(0, '#C88D56');
      tg.addColorStop(0.55, '#9F6637');
      tg.addColorStop(1, '#794A25');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(898, 490);
      ctx.quadraticCurveTo(905, 650, 845, 742);
      ctx.quadraticCurveTo(960, 765, 1075, 742);
      ctx.quadraticCurveTo(1015, 650, 1022, 490);
      ctx.closePath();
      ctx.fill();

      // Subtle trunk wood highlight
      ctx.fillStyle = 'rgba(255, 226, 186, 0.22)';
      ctx.beginPath();
      ctx.ellipse(930, 625, 24, 96, 0.08, 0, Math.PI * 2);
      ctx.fill();

      // Soft cast shadow from canopy onto upper trunk
      ctx.fillStyle = 'rgba(72, 42, 18, 0.32)';
      ctx.beginPath();
      ctx.ellipse(960, 526, 76, 32, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rich layered plump clay tree canopy matched to studio olive-sage-lime foliage palette!
      // Back lower foliage puffs (deeper muted olive-green for natural 3D depth)
      clayBall(ctx, 645, 455, 168, 128, '#8CC15A', '#629A3D', '#447429');
      clayBall(ctx, 1275, 455, 168, 128, '#87BC57', '#5E953A', '#417027');
      clayBall(ctx, 795, 515, 182, 118, '#90C45D', '#679E40', '#48782B');
      clayBall(ctx, 1125, 515, 182, 118, '#8BC05A', '#629A3D', '#447429');
      // Main lush sunlit middle puffs (warm studio sage-lime)
      clayBall(ctx, 710, 355, 188, 146, '#A9D86E', '#7BB34D', '#558837');
      clayBall(ctx, 1210, 355, 188, 146, '#A3D36A', '#76AE49', '#508334');
      clayBall(ctx, 960, 295, 238, 162, '#B6E179', '#83BA54', '#5A8E3A');
      // Warm central belly puff (clean uncluttered sculpted bed where fruits hang clearly!)
      clayBall(ctx, 960, 445, 276, 148, '#AEDB73', '#7EB650', '#568A38');

      // Soft sculpted sunlit canopy highlights
      ctx.fillStyle = 'rgba(232, 248, 182, 0.22)';
      for (const [lx, ly] of [[785, 270], [1085, 260], [635, 385], [1280, 390]]) {
        ctx.beginPath();
        ctx.ellipse(lx, ly, 44, 22, -0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      addClayGrain(ctx, 1920, 1080, 3.5);
      return c.toDataURL('image/webp', 0.9).split(',')[1];
    }

    // 2. bg_shapes.webp: Soft sunlit clay garden + framed sky-blue build mat + lower wooden shape tray!
    function renderShapesBg() {
      const w = 1920, h = 1080;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      const base = makeCleanMeadowBase();

      ctx.save();
      ctx.filter = 'blur(5px) brightness(1.03)';
      ctx.drawImage(base, -12, -12, w + 24, h + 24);
      ctx.restore();

      // Upper cozy wooden-framed craft blueprint mat (x=510..1410, y=184..710 -> 900x526)
      ctx.save();
      const bx = 510, by = 184, bw = 900, bh = 526;
      ctx.fillStyle = 'rgba(54, 88, 34, 0.26)';
      ctx.beginPath();
      ctx.roundRect(bx + 10, by + 22, bw, bh, 50);
      ctx.fill();
      const frame = ctx.createLinearGradient(0, by, 0, by + bh);
      frame.addColorStop(0, '#E8B077');
      frame.addColorStop(0.55, '#C7884F');
      frame.addColorStop(1, '#9A5F2E');
      ctx.fillStyle = frame;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 48);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 240, 212, 0.55)';
      ctx.lineWidth = 5;
      ctx.stroke();

      // Soft warm cream-sky studio mat inside frame
      const mat = ctx.createLinearGradient(0, by + 26, 0, by + bh - 26);
      mat.addColorStop(0, '#E8F7FF');
      mat.addColorStop(0.72, '#F7FCFF');
      mat.addColorStop(1, '#E6F5DA');
      ctx.fillStyle = mat;
      ctx.beginPath();
      ctx.roundRect(bx + 26, by + 24, bw - 52, bh - 48, 34);
      ctx.fill();
      // Subtle horizon meadow band at bottom of build mat
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#BFE598';
      ctx.beginPath();
      ctx.ellipse(960, by + bh + 18, 520, 96, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();

      // Lower wooden serving tray for draggable 3D clay geometric blocks (x=400..1520, y=752..1000)
      ctx.save();
      const tx = 400, ty = 754, tw = 1120, th = 248;
      ctx.fillStyle = 'rgba(50, 82, 28, 0.3)';
      ctx.beginPath();
      ctx.roundRect(tx + 8, ty + 20, tw, th, 64);
      ctx.fill();
      const trim = ctx.createLinearGradient(0, ty, 0, ty + th);
      trim.addColorStop(0, '#E7AE74');
      trim.addColorStop(0.55, '#C98950');
      trim.addColorStop(1, '#9E6130');
      ctx.fillStyle = trim;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, th, 60);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 240, 212, 0.5)';
      ctx.lineWidth = 5;
      ctx.stroke();
      const bed = ctx.createLinearGradient(0, ty + 24, 0, ty + th - 24);
      bed.addColorStop(0, '#EFE0C2');
      bed.addColorStop(0.22, '#FFF8EA');
      bed.addColorStop(1, '#F6E8CC');
      ctx.fillStyle = bed;
      ctx.beginPath();
      ctx.roundRect(tx + 26, ty + 22, tw - 52, th - 44, 42);
      ctx.fill();
      ctx.restore();

      addClayGrain(ctx, w, h, 3.5);
      return c.toDataURL('image/webp', 0.9).split(',')[1];
    }

    // 3. prop_basket.png: Chunky warm clay woven fruit basket (380x260)
    function renderBasket() {
      const w = 380, h = 260;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');

      // Main tapered sculpted clay wicker body
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(38, 66);
      ctx.bezierCurveTo(44, 195, 86, 238, 190, 242);
      ctx.bezierCurveTo(294, 238, 336, 195, 342, 66);
      ctx.closePath();
      const bg = ctx.createLinearGradient(38, 66, 342, 240);
      bg.addColorStop(0, '#E8B173');
      bg.addColorStop(0.5, '#CF8F4D');
      bg.addColorStop(1, '#9E622B');
      ctx.fillStyle = bg;
      ctx.fill();

      // Clip woven clay lattice ribs inside basket body
      ctx.clip();
      ctx.strokeStyle = 'rgba(130, 74, 28, 0.34)';
      ctx.lineWidth = 8;
      for (let y = 96; y <= 220; y += 34) {
        ctx.beginPath();
        ctx.moveTo(20, y);
        ctx.quadraticCurveTo(190, y + 22, 360, y);
        ctx.stroke();
      }
      for (let x = 70; x <= 310; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 60);
        ctx.quadraticCurveTo(190 + (x - 190) * 0.78, 155, 190 + (x - 190) * 0.65, 245);
        ctx.stroke();
      }
      // Subtle top-left clay highlight glow
      const hl = ctx.createRadialGradient(135, 118, 10, 155, 130, 155);
      hl.addColorStop(0, 'rgba(255, 244, 218, 0.32)');
      hl.addColorStop(1, 'rgba(255, 244, 218, 0)');
      ctx.fillStyle = hl;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      // Cozy 3D shaded interior mouth cavity (drawn smoothly inside rim ellipse!)
      const cavityG = ctx.createRadialGradient(190, 62, 16, 190, 72, 152);
      cavityG.addColorStop(0, '#965D2E');
      cavityG.addColorStop(0.65, '#723F1A');
      cavityG.addColorStop(1, '#522A0E');
      ctx.fillStyle = cavityG;
      ctx.beginPath();
      ctx.ellipse(190, 66, 148, 34, 0, 0, Math.PI * 2);
      ctx.fill();

      // Plump braided clay top rim lip
      ctx.save();
      const rimG = ctx.createLinearGradient(0, 34, 0, 96);
      rimG.addColorStop(0, '#F5C98E');
      rimG.addColorStop(0.55, '#D79858');
      rimG.addColorStop(1, '#A56830');
      ctx.strokeStyle = rimG;
      ctx.lineWidth = 26;
      ctx.beginPath();
      ctx.ellipse(190, 66, 152, 36, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 246, 224, 0.45)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(190, 60, 148, 32, 0, Math.PI * 0.08, Math.PI * 0.92);
      ctx.stroke();
      ctx.restore();

      addClayGrain(ctx, w, h, 3);
      return c.toDataURL('image/png').split(',')[1];
    }

    // 4. Matching wooden-rim 3D clay HUD buttons (`btn_hand` & `btn_mic`) reusing our exact studio wood rim!
    function makeWoodenHudButton(iconImg, iconScale, offsetY = 0) {
      const s = 200;
      const c = document.createElement('canvas');
      c.width = s; c.height = s;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      // Draw authentic studio wood outer rim & cream bezel from btn_replay
      ctx.drawImage(rimImg, 0, 0, s, s);

      // Paint clean glossy cream clay disc over the inner green area (radius 70px hides any mint sliver)
      clayBall(ctx, s / 2, s / 2, 70, 70, '#FFFDF7', '#FFF5E1', '#E7D4B4');

      // Stamp centered icon crisply inside
      const iw = iconImg.naturalWidth, ih = iconImg.naturalHeight;
      const sc = (s * iconScale) / Math.max(iw, ih);
      const dw = iw * sc, dh = ih * sc;
      ctx.save();
      ctx.shadowColor = 'rgba(92, 56, 26, 0.22)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 4;
      ctx.drawImage(iconImg, (s - dw) / 2, (s - dh) / 2 + offsetY, dw, dh);
      ctx.restore();
      return c.toDataURL('image/png').split(',')[1];
    }

    return {
      bg_orchard: renderOrchardBg(),
      bg_shapes: renderShapesBg(),
      prop_basket: renderBasket(),
      btn_hand: makeWoodenHudButton(handImg, 0.52, -2),
      btn_mic: makeWoodenHudButton(micImg, 0.54, 0),
    };
  }, urls);

  for (const [id, b64] of Object.entries(out)) {
    const ext = id.startsWith('bg_') ? 'webp' : 'png';
    const dest = path.join(CLAY_OUT, `${id}.${ext}`);
    fs.writeFileSync(dest, Buffer.from(b64, 'base64'));
    console.log(`Built ${id}.${ext} (${(fs.statSync(dest).size / 1024).toFixed(1)} KB)`);
  }

  await browser.close();

  // Refresh manifest.json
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
