import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import type { SfxEngine } from '../audio/Sfx';
import { PINYIN_UNITS } from '../content/pinyinCurriculum';
import { Ease, type TweenManager } from '../core/Tween';

const PINYIN_FONT = "'Comic Sans MS', 'ZCOOL KuaiLe', 'PingFang SC', sans-serif";

export interface UnitMenuPos {
  unitId: number;
  x: number;
  y: number;
}

/** Pure layout helper: lays out 9 compact visual unit pills cleanly below top progress bar. */
export function computeUnitMenuLayout(count: number): UnitMenuPos[] {
  const cols = Math.min(9, Math.max(1, count));
  const spacing = 152;
  const startX = 960 - ((cols - 1) * spacing) / 2;
  return Array.from({ length: count }, (_, i) => ({
    unitId: i + 1,
    x: Math.round(startX + i * spacing),
    y: 226,
  }));
}

/**
 * Zero-text compact Pinyin unit selector capsule:
 * - Sits cleanly at x=1332, y=118 (between top progress track and top-right Book button)
 * - Tap to expand visual badge bubbles (a o e / b p d q / zh z y / ai ui / ...) for quick unit switch!
 */
export class UnitSelectorPill extends Container {
  private readonly toggleBtn = new Container();
  private readonly pillBg = new Graphics();
  private readonly pillLabel = new Text({
    text: '',
    style: new TextStyle({ fontFamily: PINYIN_FONT, fontSize: 30, fill: 0x5c3419 }),
  });
  private readonly drawer = new Container();
  private expanded = false;
  private activeUnit = 1;
  private unlockedMax = 1;

  constructor(
    private readonly tweenMgr: TweenManager,
    private readonly sfx: SfxEngine,
    private readonly onSelect: (unitId: number) => void
  ) {
    super();

    this.toggleBtn.position.set(1332, 118);
    this.pillBg
      .roundRect(-114, -30, 228, 64, 32)
      .fill({ color: 0x4b7e9f, alpha: 0.16 });
    this.pillBg
      .roundRect(-112, -34, 224, 64, 32)
      .fill({ color: 0xfff8ea })
      .stroke({ color: 0xc98a55, width: 5 });
    this.toggleBtn.addChild(this.pillBg);

    this.pillLabel.anchor.set(0.5);
    this.pillLabel.position.set(0, -2);
    this.toggleBtn.addChild(this.pillLabel);

    this.toggleBtn.eventMode = 'static';
    this.toggleBtn.cursor = 'pointer';
    this.toggleBtn.on('pointerdown', () => {
      this.sfx.unlock();
      this.sfx.play('tap');
      this.setExpanded(!this.expanded);
    });
    this.addChild(this.toggleBtn);

    this.drawer.visible = false;
    this.addChild(this.drawer);
  }

  setState(activeUnit: number, unlockedMax: number): void {
    this.activeUnit = activeUnit;
    this.unlockedMax = unlockedMax;
    const def = PINYIN_UNITS.find((u) => u.id === activeUnit) ?? PINYIN_UNITS[0]!;
    this.pillLabel.text = `${def.badge} ▾`;
    this.rebuildDrawer();
  }

  setExpanded(open: boolean): void {
    this.expanded = open;
    this.drawer.visible = open;
    if (open) {
      this.drawer.scale.set(0.95);
      void this.tweenMgr.to(this.drawer.scale, { x: 1, y: 1 }, { duration: 180, ease: Ease.outBack });
    }
  }

  private rebuildDrawer(): void {
    this.drawer.removeChildren();
    const backdrop = new Graphics();
    backdrop
      .roundRect(230, 174, 1460, 104, 34)
      .fill({ color: 0xfff8ea, alpha: 0.96 })
      .stroke({ color: 0xc98a55, width: 6 });
    this.drawer.addChild(backdrop);

    const layout = computeUnitMenuLayout(PINYIN_UNITS.length);
    PINYIN_UNITS.forEach((unit, idx) => {
      const pos = layout[idx]!;
      const isActive = unit.id === this.activeUnit;
      const unlocked = unit.id <= this.unlockedMax;

      const node = new Container();
      node.position.set(pos.x, pos.y);
      const bg = new Graphics();
      bg.roundRect(-68, -32, 136, 64, 24)
        .fill({ color: isActive ? 0xff9a3c : unlocked ? 0xfff1cc : 0xeae0cc })
        .stroke({ color: isActive ? 0xffffff : 0xd8be94, width: 4 });
      node.addChild(bg);

      const txt = new Text({
        text: unit.badge.split(' ').slice(0, 2).join(' '),
        style: new TextStyle({
          fontFamily: PINYIN_FONT,
          fontSize: 26,
          fill: isActive ? 0xffffff : unlocked ? 0x5c3419 : 0x9b866d,
        }),
      });
      txt.anchor.set(0.5);
      node.addChild(txt);

      node.eventMode = 'static';
      node.cursor = 'pointer';
      node.on('pointerdown', () => {
        this.sfx.unlock();
        this.sfx.play('pop');
        this.setExpanded(false);
        this.onSelect(unit.id);
      });
      this.drawer.addChild(node);
    });
  }
}
