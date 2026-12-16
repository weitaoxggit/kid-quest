import { Container, Graphics } from 'pixi.js';

interface Particle {
  gfx: Graphics;
  vx: number;
  vy: number;
  gravity: number;
  rotSpeed: number;
  life: number;
  maxLife: number;
  startScale: number;
}

const COLORS = [0xffd23f, 0xff7b7b, 0x6ce5b1, 0x6ec3ff, 0xffa64d, 0xd88cff];

/**
 * Lightweight Pixi-native celebration particle system (stars, sparkles, bubbles).
 * Consumes zero CPU when idle.
 */
export class FxLayer extends Container {
  private particles: Particle[] = [];

  burst(x: number, y: number, count = 20, kind: 'star' | 'confetti' | 'bubble' = 'star'): void {
    for (let i = 0; i < count; i++) {
      const g = new Graphics();
      const color = COLORS[i % COLORS.length]!;
      if (kind === 'star') {
        this.drawStar(g, 16 + Math.random() * 12, color);
      } else if (kind === 'bubble') {
        g.circle(0, 0, 10 + Math.random() * 12).fill({ color: 0xffffff, alpha: 0.7 }).stroke({ color: 0x9ce2ff, width: 3 });
      } else {
        g.roundRect(-10, -6, 20, 12, 4).fill({ color });
      }
      g.position.set(x, y);
      this.addChild(g);

      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = kind === 'bubble' ? 90 + Math.random() * 140 : 220 + Math.random() * 380;
      this.particles.push({
        gfx: g,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (kind === 'bubble' ? 180 : 190),
        gravity: kind === 'bubble' ? -120 : 680,
        rotSpeed: (Math.random() - 0.5) * 7,
        life: 0,
        maxLife: 620 + Math.random() * 380,
        startScale: 0.8 + Math.random() * 0.55,
      });
    }
  }

  private drawStar(g: Graphics, r: number, color: number): void {
    const pts: number[] = [];
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.48;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      pts.push(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    g.poly(pts).fill({ color }).stroke({ color: 0xffffff, width: 2.5, alpha: 0.75 });
  }

  update(dtMs: number): void {
    if (!this.particles.length) return;
    const dt = Math.min(dtMs, 50) / 1000;
    const alive: Particle[] = [];
    for (const p of this.particles) {
      p.life += dtMs;
      if (p.life >= p.maxLife) {
        this.removeChild(p.gfx);
        p.gfx.destroy();
        continue;
      }
      p.vy += p.gravity * dt;
      p.gfx.x += p.vx * dt;
      p.gfx.y += p.vy * dt;
      p.gfx.rotation += p.rotSpeed * dt;
      const t = p.life / p.maxLife;
      p.gfx.alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      p.gfx.scale.set(p.startScale * (1 - t * 0.45));
      alive.push(p);
    }
    this.particles = alive;
  }

  clear(): void {
    for (const p of this.particles) {
      this.removeChild(p.gfx);
      p.gfx.destroy();
    }
    this.particles = [];
  }
}
