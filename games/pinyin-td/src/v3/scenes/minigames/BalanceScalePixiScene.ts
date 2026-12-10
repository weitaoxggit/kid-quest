import Matter from 'matter-js';
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { buildSessionItems } from '../../core/CurriculumEngine';
import { loadLocalIconTexture, PixiStage } from '../../engine/PixiStage';
import { createSceneShell, type V3SceneApi, type V3SceneHandle } from './SceneTypes';

const STROKE = 0x4a342a;

interface ScaleFruit {
  body: Matter.Body;
  view: Container;
}

/**
 * Concrete Arithmetic Balance Scale (`balance_scale`) — PixiJS v8 + Matter.js Edition:
 * - Real rigid-body fulcrum seesaw (`Matter.Constraint` pivot + spring-damped balance torque)
 * - Fruits physically drop from above into left & right scale pans with gravity & bounce
 * - Choosing (or holding up fingers for) the missing number drops that exact count of real physics
 *   fruits onto the left pan; the beam naturally rocks and settles level at 0° with a golden glow!
 */
export function mountBalanceScalePixi(host: HTMLElement, api: V3SceneApi): V3SceneHandle {
  const items = buildSessionItems(api.level, api.save);
  const shell = createSceneShell(host, api, items.length);

  let roundIdx = 0;
  let locked = false;
  let destroyed = false;
  const timers: number[] = [];

  const later = (fn: () => void, ms: number) => {
    timers.push(
      window.setTimeout(() => {
        if (!destroyed) fn();
      }, ms)
    );
  };

  let activeStage: PixiStage | null = null;
  let activeEngine: Matter.Engine | null = null;
  let scaleFruits: ScaleFruit[] = [];

  const cleanupPhysics = () => {
    if (activeEngine) {
      Matter.World.clear(activeEngine.world, false);
      Matter.Engine.clear(activeEngine);
      activeEngine = null;
    }
    scaleFruits = [];
    activeStage?.destroy();
    activeStage = null;
  };

  const renderRound = () => {
    if (destroyed) return;
    cleanupPhysics();
    if (roundIdx >= items.length) {
      api.onComplete(3);
      return;
    }
    locked = false;
    const item = items[roundIdx]!;
    const target = item.math?.target ?? 4;
    const leftA = item.math?.leftA ?? 2;
    const missingB = item.math?.missingB ?? Math.max(1, target - leftA);
    shell.setProgress(roundIdx, items.length);
    shell.setPrompt(item.promptText);

    const pool = new Set<number>([missingB]);
    const candidates = [missingB + 1, Math.max(1, missingB - 1), missingB + 2, 1, 2, 3, 4, 5];
    for (const c of candidates) {
      if (pool.size >= 3) break;
      if (c > 0 && c <= 6) pool.add(c);
    }
    const choices = [...pool].sort((a, b) => a - b);

    shell.body.innerHTML = `
      <div class="v3-scale-eq">${leftA} + <span class="v3-eq-blank" style="color:#ff6b5b">?</span> = ${target}</div>
      <div class="v3-scale-beam v3-scale-pixi-host" style="width:min(880px,92vw);height:285px;position:relative"></div>
      <div class="v3-choice-row" style="margin-top:10px">
        ${choices
          .map(
            (n) => `<button type="button" class="v3-card" style="min-width:142px;min-height:112px;padding:10px 20px" data-num="${n}">
              <span class="v3-card-token">${n}</span>
            </button>`
          )
          .join('')}
      </div>
    `;

    const beamHost = shell.body.querySelector<HTMLElement>('.v3-scale-pixi-host')!;
    const blank = shell.body.querySelector<HTMLElement>('.v3-eq-blank')!;
    const btns = Array.from(shell.body.querySelectorAll<HTMLButtonElement>('[data-num]'));

    const W = 860;
    const H = 285;
    const stage = new PixiStage({
      host: beamHost,
      width: W,
      height: H,
      className: 'v3-scale-canvas',
      lowPower: api.save.qualityMode === 'tv',
    });
    stage.canvas.style.width = '100%';
    stage.canvas.style.height = '100%';
    activeStage = stage;

    const engine = Matter.Engine.create({ gravity: { x: 0, y: 1.15, scale: 0.001 } });
    activeEngine = engine;

    const pivotX = W / 2;
    const pivotY = 205;
    const beamLen = 580;

    // Real rigid-body seesaw beam with pan walls so fruits stay stacked cleanly inside each pan
    const beamCore = Matter.Bodies.rectangle(pivotX, pivotY, beamLen, 20, { chamfer: { radius: 8 } });
    const leftWallOuter = Matter.Bodies.rectangle(pivotX - beamLen / 2 + 8, pivotY - 26, 14, 48);
    const leftWallInner = Matter.Bodies.rectangle(pivotX - 66, pivotY - 22, 12, 36);
    const rightWallOuter = Matter.Bodies.rectangle(pivotX + beamLen / 2 - 8, pivotY - 26, 14, 48);
    const rightWallInner = Matter.Bodies.rectangle(pivotX + 66, pivotY - 22, 12, 36);

    const beamBody = Matter.Body.create({
      parts: [beamCore, leftWallOuter, leftWallInner, rightWallOuter, rightWallInner],
      friction: 0.55,
      frictionAir: 0.04,
      density: 0.003,
    });

    const fulcrumConstraint = Matter.Constraint.create({
      pointA: { x: pivotX, y: pivotY },
      bodyB: beamBody,
      pointB: { x: 0, y: 0 },
      stiffness: 1,
      length: 0,
    });

    Matter.Composite.add(engine.world, [beamBody, fulcrumConstraint]);

    // PixiJS visual layers
    const bgGfx = new Graphics();
    const beamGfx = new Container();
    const fruitsLayer = new Container();
    const glowGfx = new Graphics();
    stage.root.addChild(bgGfx, glowGfx, beamGfx, fruitsLayer);

    let leftWeightCount = leftA;
    const rightWeightCount = target;

    const spawnPhysicsFruit = (side: 'left' | 'right', idx: number, artId: string) => {
      const spreadX = side === 'left' ? pivotX - 225 + (idx % 4) * 38 : pivotX + 115 + (idx % 4) * 38;
      const startY = 34 - Math.floor(idx / 4) * 42;
      const r = 20;
      const body = Matter.Bodies.circle(spreadX, startY, r, {
        restitution: 0.42,
        friction: 0.4,
        density: 0.0025,
      });
      Matter.Composite.add(engine.world, body);

      const view = new Container();
      const orb = new Graphics();
      orb.circle(0, 0, r).fill(side === 'left' ? 0xff7a59 : 0xffd23f).stroke({ color: STROKE, width: 3.5 });
      orb.circle(-6, -6, 5).fill({ color: 0xffffff, alpha: 0.55 });
      view.addChild(orb);

      void loadLocalIconTexture(artId, import.meta.env?.BASE_URL ?? './').then((tex) => {
        if (!tex || destroyed || view.destroyed) return;
        orb.visible = false;
        const sp = new Sprite(tex);
        sp.anchor.set(0.5);
        sp.width = r * 2.3;
        sp.height = r * 2.3;
        view.addChild(sp);
      });

      view.position.set(spreadX, startY);
      fruitsLayer.addChild(view);
      scaleFruits.push({ body, view });
    };

    const buildVisuals = () => {
      // Warm meadow platform & wooden fulcrum triangle
      bgGfx.roundRect(14, 10, W - 28, H - 20, 26).fill(0xfff6e5).stroke({ color: STROKE, width: 5 });
      bgGfx.roundRect(14, H - 56, W - 28, 46, 20).fill(0xc9efc0);
      // Fulcrum base triangle
      bgGfx
        .moveTo(pivotX - 48, H - 22)
        .lineTo(pivotX, pivotY - 4)
        .lineTo(pivotX + 48, H - 22)
        .closePath()
        .fill(0xd99b52)
        .stroke({ color: STROKE, width: 5, join: 'round' });

      // Seesaw wooden plank + left/right trays
      const plank = new Graphics();
      plank.roundRect(-beamLen / 2, -11, beamLen, 22, 10).fill(0xe8a85a).stroke({ color: STROKE, width: 5 });
      // Left pan dish
      plank.roundRect(-beamLen / 2 + 4, -44, 218, 36, 12).fill({ color: 0xffeed2, alpha: 0.88 }).stroke({ color: STROKE, width: 4 });
      // Right pan dish
      plank.roundRect(beamLen / 2 - 222, -44, 218, 36, 12).fill({ color: 0xffeed2, alpha: 0.88 }).stroke({ color: STROKE, width: 4 });
      // Brass center bolt
      plank.circle(0, 0, 11).fill(0xffd23f).stroke({ color: STROKE, width: 4 });
      beamGfx.addChild(plank);

      const qLabel = new Text({
        text: '+ ?',
        style: {
          fontFamily: 'ZCOOL KuaiLe, sans-serif',
          fontSize: 28,
          fontWeight: 'bold',
          fill: 0xff5f5f,
        },
      });
      qLabel.anchor.set(0.5);
      qLabel.position.set(-beamLen / 2 + 190, -26);
      qLabel.label = 'questionMark';
      beamGfx.addChild(qLabel);

      beamGfx.position.set(pivotX, pivotY);

      // Drop initial fruits onto left & right pans
      for (let i = 0; i < leftA; i += 1) {
        later(() => spawnPhysicsFruit('left', i, item.artId), i * 80);
      }
      for (let i = 0; i < target; i += 1) {
        later(() => spawnPhysicsFruit('right', i, item.artId), 120 + i * 80);
      }
    };

    void stage.whenReady().then((ok) => {
      if (!ok || destroyed) return;
      buildVisuals();
      stage.onTick((dt, elapsed) => {
        // Gentle weight-driven target angle + spring-damper torque so beam feels like a real toy seesaw
        const diff = rightWeightCount - leftWeightCount;
        const targetAngle = Math.max(-0.26, Math.min(0.26, diff * 0.085));
        const angleErr = targetAngle - beamBody.angle;
        Matter.Body.setAngularVelocity(
          beamBody,
          beamBody.angularVelocity * 0.86 + angleErr * 0.16
        );
        // Clamp angle so fruits never spill off
        if (Math.abs(beamBody.angle) > 0.3) {
          Matter.Body.setAngle(beamBody, Math.sign(beamBody.angle) * 0.3);
          Matter.Body.setAngularVelocity(beamBody, 0);
        }

        Matter.Engine.update(engine, Math.min(22, dt * 1000));
        beamGfx.rotation = beamBody.angle;

        for (const sf of scaleFruits) {
          sf.view.position.set(sf.body.position.x, sf.body.position.y);
          sf.view.rotation = sf.body.angle;
        }

        // Golden balance equilibrium halo when equal!
        glowGfx.clear();
        if (leftWeightCount === rightWeightCount) {
          const pulse = 0.25 + 0.12 * Math.sin(elapsed * 6);
          glowGfx.circle(pivotX, pivotY, 120).fill({ color: 0xffd23f, alpha: pulse });
        }
      });
    });

    const pickNum = (val: number, btn?: HTMLButtonElement) => {
      if (locked || destroyed) return;
      if (val === missingB) {
        locked = true;
        leftWeightCount = leftA + missingB;
        blank.textContent = String(missingB);
        blank.style.color = '#31a354';
        btn?.classList.add('is-right');

        const qNode = beamGfx.getChildByLabel('questionMark');
        if (qNode) qNode.visible = false;

        // Rain down the exact missing fruits onto the left pan!
        for (let i = 0; i < missingB; i += 1) {
          later(() => {
            spawnPhysicsFruit('left', leftA + i, item.artId);
            api.fx.playSfx('pop');
          }, i * 110);
        }

        const r = beamHost.getBoundingClientRect();
        stage.shake(6, 0.2);
        api.fx.burst(r.left + r.width / 2, r.top + r.height * 0.35, 26, 'star');
        api.fx.playSfx('correct');
        api.audio.playVoice('good', '天平平衡啦！太聪明了！');
        later(() => {
          roundIdx += 1;
          renderRound();
        }, 1450);
      } else {
        btn?.classList.add('is-wrong');
        stage.shake(4, 0.14);
        api.fx.playSfx('gentle');
        api.audio.playVoice('oops', '再数一数右边有几个哦');
        later(() => btn?.classList.remove('is-wrong'), 360);
      }
    };

    btns.forEach((b) => b.addEventListener('click', () => pickNum(Number(b.dataset.num), b)));
    shell.promptBtn.onclick = () => api.audio.playVoice(item.promptAudioId, item.promptText);
    api.audio.playVoice(item.promptAudioId, item.promptText);
  };

  const unsubFingers = api.hand.on('fingers', ({ count, confirmed }) => {
    if (!locked && confirmed && count > 0) {
      const btn = shell.body.querySelector<HTMLButtonElement>(`[data-num="${count}"]`);
      btn?.click();
    }
  });

  renderRound();

  return {
    destroy() {
      destroyed = true;
      timers.forEach((t) => window.clearTimeout(t));
      unsubFingers();
      cleanupPhysics();
      shell.wrap.remove();
    },
  };
}
