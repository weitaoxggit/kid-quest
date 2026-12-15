#!/usr/bin/env node
/**
 * Render high-craft 3D soft-clay backgrounds and props for Kid-Quest v5 using headless Chromium Canvas:
 * - bg_map.png (1920x1080): floating clay island with winding sandy path & 6 level clearings
 * - bg_picnic.png (1920x1080): sunlit clay meadow with checkered picnic blanket & wooden tray
 * - prop_cookie_blank.png (280x280): 3D clay butter cookie with smooth cream frosting center
 * - prop_bubble.png (380x280): glossy 3D clay thought cloud bubble
 * - prop_fog_cloud.png (380x250): fluffy 3D clay cloud cluster to gently veil future stops
 * - doudou_clay.png (400x440): cute full-body 3D clay orange-cream fox mascot Doudou
 * Then updates public/assets/v5/manifest.json.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CLAY_OUT = path.join(ROOT, 'public', 'assets', 'v5', 'clay');
const FLUENT_DIR = path.join(ROOT, 'public', 'assets', 'v5', 'fluent');
const MANIFEST_OUT = path.join(ROOT, 'public', 'assets', 'v5', 'manifest.json');

fs.mkdirSync(CLAY_OUT, { recursive: true });

// Canonical 6 level stop coordinates in 1920x1080 design space (mirrored in MapScene.ts)
const MAP_NODES = [
  { x: 520, y: 690 },
  { x: 690, y: 475 },
  { x: 960, y: 445 },
  { x: 1095, y: 655 },
  { x: 1355, y: 675 },
  { x: 1470, y: 465 },
];

async function main() {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();

  const rendered = await page.evaluate((nodes) => {
    // Shared clay drawing primitives with radial 3D lighting + soft shadows
    function clayBall(ctx, cx, cy, rx, ry, lightColor, midColor, darkColor) {
      ctx.save();
      const grad = ctx.createRadialGradient(
        cx - rx * 0.32,
        cy - ry * 0.35,
        Math.min(rx, ry) * 0.08,
        cx,
        cy,
        Math.max(rx, ry) * 1.1
      );
      grad.addColorStop(0, lightColor);
      grad.addColorStop(0.55, midColor);
      grad.addColorStop(1, darkColor);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // Subtle top-left clay specular kiss
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.28, cy - ry * 0.32, rx * 0.28, ry * 0.18, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawCloud(ctx, cx, cy, scale = 1, alpha = 1) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      // Soft underside shadow
      ctx.fillStyle = 'rgba(120, 178, 220, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, 34, 108, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      // Puffs
      clayBall(ctx, -64, 8, 48, 38, '#FFFFFF', '#F4FAFF', '#D5EAF8');
      clayBall(ctx, 64, 10, 46, 36, '#FFFFFF', '#F4FAFF', '#D5EAF8');
      clayBall(ctx, -20, -16, 56, 46, '#FFFFFF', '#F8FCFF', '#DCEEFB');
      clayBall(ctx, 30, -8, 50, 42, '#FFFFFF', '#F7FBFF', '#D9ECFA');
      clayBall(ctx, 0, 12, 68, 34, '#FFFFFF', '#F6FBFF', '#D8ECFA');
      ctx.restore();
    }

    function drawClayPineTree(ctx, x, y, scale = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      // Contact shadow
      ctx.fillStyle = 'rgba(56, 108, 42, 0.24)';
      ctx.beginPath();
      ctx.ellipse(4, 10, 52, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      // Trunk
      const tg = ctx.createLinearGradient(-16, -55, 18, 10);
      tg.addColorStop(0, '#B57B48');
      tg.addColorStop(0.5, '#966135');
      tg.addColorStop(1, '#754825');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.roundRect(-14, -46, 28, 56, 12);
      ctx.fill();
      // 3 layered clay pine cones
      const drawTier = (ty, rx, ry) => {
        ctx.save();
        const g = ctx.createRadialGradient(-rx * 0.28, ty - ry * 0.35, 6, 0, ty, Math.max(rx, ry) * 1.25);
        g.addColorStop(0, '#96DF6A');
        g.addColorStop(0.52, '#62B84A');
        g.addColorStop(1, '#3D8934');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, ty - ry);
        ctx.bezierCurveTo(rx * 0.65, ty - ry * 0.35, rx * 1.15, ty + ry * 0.45, rx * 0.82, ty + ry * 0.72);
        ctx.quadraticCurveTo(0, ty + ry * 1.05, -rx * 0.82, ty + ry * 0.72);
        ctx.bezierCurveTo(-rx * 1.15, ty + ry * 0.45, -rx * 0.65, ty - ry * 0.35, 0, ty - ry);
        ctx.fill();
        ctx.restore();
      };
      drawTier(-56, 62, 46);
      drawTier(-98, 48, 40);
      drawTier(-134, 34, 34);
      ctx.restore();
    }

    function drawClayRoundTree(ctx, x, y, scale = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(56, 108, 42, 0.24)';
      ctx.beginPath();
      ctx.ellipse(4, 12, 62, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      // Trunk
      const tg = ctx.createLinearGradient(-18, -70, 20, 10);
      tg.addColorStop(0, '#B97E4B');
      tg.addColorStop(0.55, '#965F33');
      tg.addColorStop(1, '#714421');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.roundRect(-16, -72, 32, 82, 14);
      ctx.fill();
      // Canopy cluster
      clayBall(ctx, -40, -104, 46, 42, '#A7EB70', '#70C44C', '#499335');
      clayBall(ctx, 42, -100, 44, 40, '#9FE46B', '#68BC46', '#458C32');
      clayBall(ctx, 0, -138, 54, 48, '#B6F27E', '#7CCF54', '#509C3A');
      clayBall(ctx, 4, -92, 50, 38, '#A9EB73', '#73C64E', '#4A9536');
      ctx.restore();
    }

    function drawClayBush(ctx, x, y, scale = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(52, 102, 38, 0.22)';
      ctx.beginPath();
      ctx.ellipse(2, 14, 58, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      clayBall(ctx, -32, 0, 32, 26, '#9DE46C', '#69BE47', '#448E31');
      clayBall(ctx, 32, 2, 30, 24, '#95DE66', '#61B642', '#3F882E');
      clayBall(ctx, 0, -12, 38, 30, '#B0EE7B', '#76CA51', '#4C9836');
      ctx.restore();
    }

    function drawClayFlower(ctx, x, y, petalColor = '#FF8FA3', scale = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      // Stem
      ctx.strokeStyle = '#53A63D';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 22);
      ctx.stroke();
      // 5 rounded clay petals
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(a) * 12;
        const py = Math.sin(a) * 12;
        clayBall(ctx, px, py, 9, 9, '#FFFFFF', petalColor, petalColor);
      }
      clayBall(ctx, 0, 0, 8, 8, '#FFF4A3', '#FFD23F', '#E69F17');
      ctx.restore();
    }

    function drawPebble(ctx, x, y, rx, ry, rot = 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = 'rgba(70, 90, 60, 0.18)';
      ctx.beginPath();
      ctx.ellipse(2, 5, rx, ry * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
      clayBall(ctx, 0, 0, rx, ry, '#D8DEE4', '#B1BAC2', '#87929C');
      ctx.restore();
    }

    function addSubtleClayGrain(ctx, w, h, amount = 7) {
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      let seed = 1337;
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

    // ============ 1. bg_map (1920x1080) ============
    function renderMapBg() {
      const w = 1920, h = 1080;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');

      // Sky gradient with warm sun glow
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#6BC0F2');
      sky.addColorStop(0.45, '#A4DEFF');
      sky.addColorStop(1, '#DAF3FF');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Soft top-center sunlight radiance
      const sunGlow = ctx.createRadialGradient(840, 120, 30, 840, 120, 720);
      sunGlow.addColorStop(0, 'rgba(255, 250, 224, 0.55)');
      sunGlow.addColorStop(0.5, 'rgba(255, 248, 215, 0.16)');
      sunGlow.addColorStop(1, 'rgba(255, 248, 215, 0)');
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, w, h);

      // Background ambient clouds (far edges so they never clash with HUD)
      drawCloud(ctx, 130, 440, 1.15, 0.92);
      drawCloud(ctx, 1820, 360, 1.05, 0.92);
      drawCloud(ctx, 760, 175, 0.72, 0.88);
      drawCloud(ctx, 1180, 155, 0.62, 0.8);

      // Helper for organic rounded clay island silhouette
      function traceIslandPath(yOff = 0, scaleY = 1) {
        ctx.beginPath();
        ctx.moveTo(220, 560 * scaleY + yOff);
        ctx.bezierCurveTo(190, 380 * scaleY + yOff, 420, 290 * scaleY + yOff, 680, 300 * scaleY + yOff);
        ctx.bezierCurveTo(880, 308 * scaleY + yOff, 980, 245 * scaleY + yOff, 1230, 245 * scaleY + yOff);
        ctx.bezierCurveTo(1520, 245 * scaleY + yOff, 1750, 355 * scaleY + yOff, 1745, 565 * scaleY + yOff);
        ctx.bezierCurveTo(1740, 775 * scaleY + yOff, 1520, 915 * scaleY + yOff, 1255, 925 * scaleY + yOff);
        ctx.bezierCurveTo(1040, 933 * scaleY + yOff, 910, 895 * scaleY + yOff, 710, 918 * scaleY + yOff);
        ctx.bezierCurveTo(440, 948 * scaleY + yOff, 245, 765 * scaleY + yOff, 220, 560 * scaleY + yOff);
        ctx.closePath();
      }

      // Soft floating drop shadow beneath island
      ctx.save();
      ctx.filter = 'blur(28px)';
      ctx.fillStyle = 'rgba(72, 132, 182, 0.28)';
      traceIslandPath(88);
      ctx.fill();
      ctx.restore();

      // Earth crust (thick 3D caramel clay base)
      ctx.save();
      traceIslandPath(52);
      const earthGrad = ctx.createLinearGradient(0, 560, 0, 1000);
      earthGrad.addColorStop(0, '#CE915C');
      earthGrad.addColorStop(0.55, '#B2723F');
      earthGrad.addColorStop(1, '#8C5328');
      ctx.fillStyle = earthGrad;
      ctx.fill();
      // Subtle clay cliff highlight band
      ctx.strokeStyle = 'rgba(255, 225, 185, 0.28)';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.restore();

      // Main lush clay grass surface
      ctx.save();
      traceIslandPath(0);
      const grassGrad = ctx.createRadialGradient(820, 420, 80, 960, 620, 880);
      grassGrad.addColorStop(0, '#A6E66E');
      grassGrad.addColorStop(0.55, '#7DD056');
      grassGrad.addColorStop(1, '#5DB041');
      ctx.fillStyle = grassGrad;
      ctx.fill();

      // Clip interior for sandy path & grass surface texture
      ctx.clip();

      // Subtle grass rim thickness shadow at bottom edge
      ctx.save();
      ctx.lineWidth = 36;
      ctx.strokeStyle = 'rgba(46, 108, 34, 0.22)';
      traceIslandPath(-6);
      ctx.stroke();
      ctx.restore();

      // Gentle sunlit meadow patches
      ctx.fillStyle = 'rgba(218, 255, 156, 0.22)';
      ctx.beginPath();
      ctx.ellipse(620, 510, 320, 140, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(1340, 580, 290, 130, 0.12, 0, Math.PI * 2);
      ctx.fill();

      // Winding S-curve sandy path connecting the 6 canonical level nodes
      function traceRoad(ctx) {
        ctx.beginPath();
        ctx.moveTo(395, 765);
        ctx.bezierCurveTo(435, 735, 470, 715, nodes[0].x, nodes[0].y);
        ctx.bezierCurveTo(585, 645, 580, 515, nodes[1].x, nodes[1].y);
        ctx.bezierCurveTo(790, 435, 865, 425, nodes[2].x, nodes[2].y);
        ctx.bezierCurveTo(1065, 465, 1005, 610, nodes[3].x, nodes[3].y);
        ctx.bezierCurveTo(1180, 705, 1265, 705, nodes[4].x, nodes[4].y);
        ctx.bezierCurveTo(1445, 640, 1480, 555, nodes[5].x, nodes[5].y);
        ctx.bezierCurveTo(1465, 395, 1380, 330, 1315, 290);
      }

      // Outer grass-to-sand recessed bevel border
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      traceRoad(ctx);
      ctx.strokeStyle = '#62B345';
      ctx.lineWidth = 148;
      ctx.stroke();

      traceRoad(ctx);
      ctx.strokeStyle = '#DEC08A';
      ctx.lineWidth = 132;
      ctx.stroke();

      // Warm cream-sand road center
      traceRoad(ctx);
      const sandGrad = ctx.createLinearGradient(320, 820, 1520, 340);
      sandGrad.addColorStop(0, '#F8E7BE');
      sandGrad.addColorStop(0.5, '#F4DFAF');
      sandGrad.addColorStop(1, '#F9E9C2');
      ctx.strokeStyle = sandGrad;
      ctx.lineWidth = 116;
      ctx.stroke();

      // Soft flat circular sand clearings blended smoothly into the sandy road
      for (const n of nodes) {
        const cg = ctx.createRadialGradient(n.x, n.y + 18, 28, n.x, n.y + 18, 118);
        cg.addColorStop(0, '#FDF1D2');
        cg.addColorStop(0.72, '#F5E1B4');
        cg.addColorStop(1, 'rgba(244, 223, 175, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(n.x, n.y + 18, 122, 78, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle dashed stepping-stone dots along path
      ctx.save();
      traceRoad(ctx);
      ctx.strokeStyle = 'rgba(255, 250, 234, 0.55)';
      ctx.lineWidth = 12;
      ctx.setLineDash([4, 34]);
      ctx.stroke();
      ctx.restore();

      ctx.restore(); // end island clip

      // Island top glossy edge kiss
      ctx.save();
      traceIslandPath(0);
      ctx.strokeStyle = 'rgba(230, 255, 180, 0.38)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();

      // Decorative sculpted clay flora around the island perimeter (away from level nodes!)
      drawClayPineTree(ctx, 355, 430, 0.85);
      drawClayRoundTree(ctx, 515, 365, 0.92);
      drawClayBush(ctx, 640, 345, 0.82);

      drawClayBush(ctx, 790, 775, 1.05);
      drawClayBush(ctx, 1380, 820, 0.95);
      drawClayPineTree(ctx, 1625, 695, 1.05);
      drawClayRoundTree(ctx, 1595, 425, 0.72);

      // Cute clay flowers & pebbles
      drawClayFlower(ctx, 580, 395, '#FF8FA3', 0.9);
      drawClayFlower(ctx, 845, 345, '#FFF5C2', 0.75);
      drawClayFlower(ctx, 1175, 475, '#FF9E7D', 0.92);
      drawClayFlower(ctx, 705, 735, '#FFB3C6', 0.82);
      drawClayFlower(ctx, 1280, 815, '#FFF5C2', 0.85);
      drawClayFlower(ctx, 1590, 745, '#FF8FA3', 0.88);
      drawClayFlower(ctx, 290, 680, '#FFF5C2', 0.78);
      drawPebble(ctx, 945, 760, 18, 12, -0.2);
      drawPebble(ctx, 972, 772, 11, 8, 0.3);
      drawPebble(ctx, 1140, 370, 14, 9, 0.15);

      // Soft foreground corner clouds
      drawCloud(ctx, 120, 990, 1.65, 0.94);
      drawCloud(ctx, 1810, 1005, 1.7, 0.94);

      addSubtleClayGrain(ctx, w, h, 4);
      return c.toDataURL('image/webp', 0.92).split(',')[1];
    }

    // ============ 2. bg_picnic (1920x1080) ============
    function renderPicnicBg() {
      const w = 1920, h = 1080;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');

      // Warm sunny sky
      const sky = ctx.createLinearGradient(0, 0, 0, 620);
      sky.addColorStop(0, '#74C7F7');
      sky.addColorStop(0.55, '#B6E6FF');
      sky.addColorStop(1, '#E9F9FF');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Soft sun glow top-left
      const sun = ctx.createRadialGradient(280, 120, 20, 280, 120, 560);
      sun.addColorStop(0, 'rgba(255, 250, 210, 0.75)');
      sun.addColorStop(0.45, 'rgba(255, 245, 195, 0.22)');
      sun.addColorStop(1, 'rgba(255, 245, 195, 0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, 650);

      // Clouds (keep top-center clean sky for the progress bean bar)
      drawCloud(ctx, 320, 165, 0.9, 0.92);
      drawCloud(ctx, 1520, 145, 1.05, 0.92);

      // Distant soft clay hill
      const farHill = ctx.createLinearGradient(0, 380, 0, 640);
      farHill.addColorStop(0, '#A8E57C');
      farHill.addColorStop(1, '#7DCA5A');
      ctx.fillStyle = farHill;
      ctx.beginPath();
      ctx.moveTo(0, 520);
      ctx.bezierCurveTo(420, 390, 760, 420, 1080, 480);
      ctx.bezierCurveTo(1420, 540, 1660, 410, 1920, 465);
      ctx.lineTo(1920, 750);
      ctx.lineTo(0, 750);
      ctx.closePath();
      ctx.fill();

      // Main foreground clay meadow
      const meadow = ctx.createRadialGradient(960, 560, 100, 960, 760, 1150);
      meadow.addColorStop(0, '#9BE068');
      meadow.addColorStop(0.55, '#78CA53');
      meadow.addColorStop(1, '#58A83B');
      ctx.fillStyle = meadow;
      ctx.beginPath();
      ctx.moveTo(0, 545);
      ctx.quadraticCurveTo(960, 470, 1920, 545);
      ctx.lineTo(1920, 1080);
      ctx.lineTo(0, 1080);
      ctx.closePath();
      ctx.fill();

      // Framing clay trees on far left and right (keeps center 60% calm & open!)
      drawClayRoundTree(ctx, 165, 585, 1.45);
      drawClayPineTree(ctx, 330, 550, 1.0);
      drawClayBush(ctx, 95, 650, 1.35);
      drawClayBush(ctx, 295, 635, 0.95);

      drawClayRoundTree(ctx, 1755, 580, 1.48);
      drawClayPineTree(ctx, 1590, 545, 0.98);
      drawClayBush(ctx, 1825, 648, 1.35);
      drawClayBush(ctx, 1625, 630, 0.95);

      // Cozy checkered clay picnic blanket in the center meadow (perspective trapezoid with rounded corners)
      ctx.save();
      // Drop shadow
      ctx.fillStyle = 'rgba(42, 92, 32, 0.25)';
      ctx.beginPath();
      ctx.roundRect(505, 535, 910, 200, 48);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(575, 520);
      ctx.quadraticCurveTo(960, 504, 1345, 520);
      ctx.quadraticCurveTo(1415, 528, 1445, 650);
      ctx.quadraticCurveTo(1450, 718, 1365, 725);
      ctx.quadraticCurveTo(960, 742, 555, 725);
      ctx.quadraticCurveTo(470, 718, 475, 650);
      ctx.quadraticCurveTo(505, 528, 575, 520);
      ctx.closePath();
      ctx.fillStyle = '#FFF6E6';
      ctx.fill();
      ctx.save();
      ctx.clip();
      // Gingham stripes
      ctx.fillStyle = 'rgba(255, 126, 107, 0.36)';
      for (let x = 440; x < 1480; x += 92) {
        ctx.fillRect(x, 490, 46, 260);
      }
      ctx.fillStyle = 'rgba(255, 110, 92, 0.30)';
      for (let y = 505; y < 745; y += 64) {
        ctx.fillRect(440, y, 1040, 32);
      }
      // Top-down shading for 3D blanket softness
      const bgSh = ctx.createLinearGradient(0, 505, 0, 735);
      bgSh.addColorStop(0, 'rgba(255,255,255,0.22)');
      bgSh.addColorStop(0.7, 'rgba(0,0,0,0)');
      bgSh.addColorStop(1, 'rgba(130, 62, 46, 0.16)');
      ctx.fillStyle = bgSh;
      ctx.fillRect(440, 490, 1040, 260);
      ctx.restore();
      // Soft blanket stitched border
      ctx.strokeStyle = '#F6DAC2';
      ctx.lineWidth = 8;
      ctx.stroke();
      ctx.restore();

      // Cute flowers on meadow flanks
      drawClayFlower(ctx, 360, 700, '#FFB3C6', 1.0);
      drawClayFlower(ctx, 250, 785, '#FFF4B2', 0.9);
      drawClayFlower(ctx, 1560, 705, '#FF9E7D', 1.0);
      drawClayFlower(ctx, 1665, 790, '#FFF4B2', 0.92);

      // Sculpted 3D Clay Wooden Serving Tray at bottom center (holds the 2 or 3 draggable foods!)
      ctx.save();
      const tx = 360, ty = 740, tw = 1200, th = 278;
      // Contact shadow
      ctx.fillStyle = 'rgba(42, 86, 28, 0.32)';
      ctx.beginPath();
      ctx.roundRect(tx + 8, ty + 24, tw, th, 72);
      ctx.fill();
      // Outer wooden rim (thick clay bevel)
      const rimGrad = ctx.createLinearGradient(0, ty, 0, ty + th);
      rimGrad.addColorStop(0, '#E7AE74');
      rimGrad.addColorStop(0.55, '#C98950');
      rimGrad.addColorStop(1, '#9E6130');
      ctx.fillStyle = rimGrad;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, th, 70);
      ctx.fill();
      // Top highlight on wooden rim
      ctx.strokeStyle = 'rgba(255, 240, 212, 0.55)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(tx + 4, ty + 4, tw - 8, th - 8, 66);
      ctx.stroke();
      // Inner recessed cream clay tray bed
      const innerGrad = ctx.createLinearGradient(0, ty + 24, 0, ty + th - 24);
      innerGrad.addColorStop(0, '#EFE0C2');
      innerGrad.addColorStop(0.2, '#FFF8EA');
      innerGrad.addColorStop(1, '#F7EAD0');
      ctx.fillStyle = innerGrad;
      ctx.beginPath();
      ctx.roundRect(tx + 28, ty + 24, tw - 56, th - 48, 50);
      ctx.fill();
      // Subtle inner rim shadow
      ctx.strokeStyle = 'rgba(155, 102, 55, 0.25)';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.restore();

      addSubtleClayGrain(ctx, w, h, 4);
      return c.toDataURL('image/webp', 0.92).split(',')[1];
    }

    // ============ 3. prop_cookie_blank (280x280) ============
    function renderCookie() {
      const s = 280;
      const c = document.createElement('canvas');
      c.width = s; c.height = s;
      const ctx = c.getContext('2d');
      const cx = 140, cy = 140;
      // Scalloped clay cookie edge (16 soft bumps)
      ctx.save();
      const grad = ctx.createRadialGradient(110, 102, 16, cx, cy, 128);
      grad.addColorStop(0, '#F5C47A');
      grad.addColorStop(0.6, '#DF9D4B');
      grad.addColorStop(1, '#B3702A');
      ctx.fillStyle = grad;
      ctx.beginPath();
      const bumps = 16;
      for (let i = 0; i <= bumps * 4; i++) {
        const a = (i / (bumps * 4)) * Math.PI * 2;
        const r = 114 + Math.sin(a * bumps) * 7;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 236, 198, 0.5)';
      ctx.lineWidth = 4;
      ctx.stroke();
      // Cream icing center disc (high contrast for pinyin letters!)
      clayBall(ctx, cx, cy, 92, 92, '#FFFDF7', '#FFF5DF', '#EBD7B4');
      ctx.restore();
      return c.toDataURL('image/png').split(',')[1];
    }

    // ============ 4. prop_bubble (380x280) ============
    function renderBubble() {
      const w = 380, h = 280;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      // Trailing thought dots (bottom-left)
      clayBall(ctx, 48, 240, 16, 15, '#FFFFFF', '#F7FBFF', '#D4E4F2');
      clayBall(ctx, 86, 206, 24, 22, '#FFFFFF', '#F7FBFF', '#D4E4F2');
      // Main fluffy thought cloud
      const puffs = [
        [135, 118, 66, 56],
        [275, 122, 66, 54],
        [178, 84, 72, 62],
        [242, 86, 68, 58],
        [205, 148, 92, 56],
      ];
      // Soft shadow outline
      ctx.save();
      ctx.fillStyle = 'rgba(130, 168, 202, 0.25)';
      for (const [x, y, rx, ry] of puffs) {
        ctx.beginPath();
        ctx.ellipse(x, y + 10, rx + 3, ry + 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      for (const [x, y, rx, ry] of puffs) {
        clayBall(ctx, x, y, rx, ry, '#FFFFFF', '#F9FCFF', '#DCEAF6');
      }
      // Clean flat white center so item/question mark reads sharply
      const center = ctx.createRadialGradient(205, 112, 10, 205, 120, 110);
      center.addColorStop(0, '#FFFFFF');
      center.addColorStop(0.85, '#FBFEFF');
      center.addColorStop(1, 'rgba(251,254,255,0)');
      ctx.fillStyle = center;
      ctx.beginPath();
      ctx.ellipse(205, 118, 108, 68, 0, 0, Math.PI * 2);
      ctx.fill();
      return c.toDataURL('image/png').split(',')[1];
    }

    // ============ 5. prop_fog_cloud (380x250) ============
    function renderFogCloud() {
      const w = 380, h = 250;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      drawCloud(ctx, 190, 130, 1.48, 1);
      return c.toDataURL('image/png').split(',')[1];
    }

    // ============ 6. doudou_clay (400x440) ============
    function renderDoudou() {
      const w = 400, h = 440;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');

      // Fluffy orange-and-cream tail (behind body on left)
      ctx.save();
      ctx.translate(105, 295);
      ctx.rotate(-0.45);
      clayBall(ctx, 0, 0, 48, 72, '#FFA954', '#F07E2E', '#C95B1A');
      clayBall(ctx, -4, -38, 34, 38, '#FFFFFF', '#FFF4DE', '#EBD4B4');
      ctx.restore();

      // Stubby clay legs
      clayBall(ctx, 166, 375, 26, 32, '#FF9D47', '#E67328', '#B85016');
      clayBall(ctx, 236, 375, 26, 32, '#FF9D47', '#E67328', '#B85016');

      // Chubby round clay body
      clayBall(ctx, 200, 305, 68, 76, '#FFA854', '#EE7B2D', '#C45718');
      // Soft cream belly patch
      clayBall(ctx, 200, 314, 44, 52, '#FFFFFF', '#FFF3DB', '#E8D2B0');

      // Left arm down, right arm waving cheerfully!
      ctx.save();
      ctx.translate(132, 286);
      ctx.rotate(0.45);
      clayBall(ctx, 0, 0, 22, 34, '#FFA450', '#EA782B', '#C25517');
      ctx.restore();
      ctx.save();
      ctx.translate(274, 256);
      ctx.rotate(-0.85);
      clayBall(ctx, 0, 0, 22, 38, '#FFA450', '#EA782B', '#C25517');
      ctx.restore();

      // Pointy fox ears
      const drawEar = (cx, cy, rot) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        const eg = ctx.createRadialGradient(-10, -18, 4, 0, 0, 62);
        eg.addColorStop(0, '#FFA852');
        eg.addColorStop(0.55, '#EC7A2C');
        eg.addColorStop(1, '#BF5216');
        ctx.fillStyle = eg;
        ctx.beginPath();
        ctx.moveTo(0, -56);
        ctx.quadraticCurveTo(42, -10, 34, 34);
        ctx.quadraticCurveTo(0, 44, -34, 34);
        ctx.quadraticCurveTo(-42, -10, 0, -56);
        ctx.fill();
        // Dark clay ear tip
        ctx.save();
        ctx.clip();
        ctx.fillStyle = '#5A3A24';
        ctx.beginPath();
        ctx.ellipse(0, -48, 22, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        // Warm inner ear
        ctx.fillStyle = '#FFCFAA';
        ctx.beginPath();
        ctx.moveTo(0, -28);
        ctx.quadraticCurveTo(22, -2, 18, 22);
        ctx.quadraticCurveTo(0, 28, -18, 22);
        ctx.quadraticCurveTo(-22, -2, 0, -28);
        ctx.fill();
        ctx.restore();
      };
      drawEar(138, 108, -0.32);
      drawEar(262, 108, 0.32);

      // Big round cute clay fox head
      clayBall(ctx, 200, 184, 96, 86, '#FFB05D', '#F07E2F', '#C85B1A');
      // Cream cheeks / muzzle
      clayBall(ctx, 160, 214, 52, 38, '#FFFDF7', '#FFF2DA', '#EAD3B1');
      clayBall(ctx, 240, 214, 52, 38, '#FFFDF7', '#FFF2DA', '#EAD3B1');
      clayBall(ctx, 200, 216, 56, 36, '#FFFDF7', '#FFF4DE', '#EBD6B6');

      // Rosy clay blush
      ctx.fillStyle = 'rgba(255, 130, 130, 0.35)';
      ctx.beginPath();
      ctx.ellipse(134, 208, 18, 11, 0, 0, Math.PI * 2);
      ctx.ellipse(266, 208, 18, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Big shiny glossy eyes
      const drawEye = (ex, ey) => {
        clayBall(ctx, ex, ey, 16, 19, '#553B2C', '#2E1E15', '#1B110B');
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(ex - 5, ey - 6, 5.5, 6.5, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 4, ey + 6, 2.8, 0, Math.PI * 2);
        ctx.fill();
      };
      drawEye(162, 178);
      drawEye(238, 178);

      // Cute round brown nose
      clayBall(ctx, 200, 202, 13, 10, '#6B4632', '#42281A', '#26160D');

      // Happy open smile
      ctx.fillStyle = '#52261C';
      ctx.beginPath();
      ctx.arc(200, 219, 17, 0.05 * Math.PI, 0.95 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FF8A8A';
      ctx.beginPath();
      ctx.ellipse(200, 230, 10, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      addSubtleClayGrain(ctx, w, h, 4);
      return c.toDataURL('image/png').split(',')[1];
    }

    // ============ 7. prop_hand_clay (260x260) ============
    function renderClayHand() {
      const s = 260;
      const c = document.createElement('canvas');
      c.width = s; c.height = s;
      const ctx = c.getContext('2d');
      ctx.save();
      ctx.translate(130, 138);
      // Soft drop shadow
      ctx.fillStyle = 'rgba(72, 100, 130, 0.22)';
      ctx.beginPath();
      ctx.ellipse(6, 32, 62, 74, 0.1, 0, Math.PI * 2);
      ctx.fill();

      // Cute plump white cartoon 3D clay glove pointing up
      // Cuff / wrist
      clayBall(ctx, 4, 72, 42, 26, '#FFFFFF', '#EEF5FC', '#CBDCEF');
      // Folded fingers (right side)
      clayBall(ctx, 48, 8, 22, 26, '#FFFFFF', '#F5FAFF', '#D5E4F2');
      clayBall(ctx, 26, -2, 22, 28, '#FFFFFF', '#F7FBFF', '#D8E7F5');
      clayBall(ctx, 2, -6, 22, 30, '#FFFFFF', '#F8FCFF', '#DAE9F6');
      // Palm
      clayBall(ctx, 4, 24, 54, 48, '#FFFFFF', '#F7FBFF', '#D6E6F4');
      // Thumb on left
      ctx.save();
      ctx.translate(-52, 22);
      ctx.rotate(-0.55);
      clayBall(ctx, 0, 0, 20, 32, '#FFFFFF', '#F7FBFF', '#D6E6F4');
      ctx.restore();
      // Pointing index finger straight up!
      clayBall(ctx, -20, -56, 20, 56, '#FFFFFF', '#F9FCFF', '#D8E7F5');
      // Subtle cute glove crease lines
      ctx.strokeStyle = 'rgba(130, 160, 195, 0.32)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-6, 28);
      ctx.lineTo(-4, 48);
      ctx.moveTo(12, 26);
      ctx.lineTo(14, 46);
      ctx.stroke();
      ctx.restore();
      return c.toDataURL('image/png').split(',')[1];
    }

    return {
      bg_map: renderMapBg(),
      bg_picnic: renderPicnicBg(),
      prop_cookie_blank: renderCookie(),
      prop_bubble: renderBubble(),
      prop_fog_cloud: renderFogCloud(),
      doudou_clay: renderDoudou(),
      prop_hand_clay: renderClayHand(),
    };
  }, MAP_NODES);

  // Clean up old oversized PNG backgrounds if replaced by WebP
  for (const oldBg of ['bg_map.png', 'bg_picnic.png']) {
    const p = path.join(CLAY_OUT, oldBg);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
  for (const [id, b64] of Object.entries(rendered)) {
    const ext = id.startsWith('bg_') ? 'webp' : 'png';
    const outPath = path.join(CLAY_OUT, `${id}.${ext}`);
    fs.writeFileSync(outPath, Buffer.from(b64, 'base64'));
    console.log(`Rendered ${id}.${ext} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
  }

  await browser.close();

  // Refresh manifest.json with all clay + fluent assets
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
