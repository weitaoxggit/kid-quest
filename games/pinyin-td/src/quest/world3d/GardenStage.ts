import * as THREE from 'three';
import {
  DoudouRig,
  MonsterRig,
  PlantRig,
  attachBlobShadow,
  disposeObjectTree,
  setCastShadow,
  toonMat,
  type MascotMood,
  type MonsterVariant,
  type PlantVariant,
} from './CharacterRig';
import type { QualityConfig } from './QualityProfile';
import type { Point2D } from '../input/GesturePrimitives';

export type StageMode = 'lobby' | 'defense' | 'backdrop';

/**
 * Sunny 3D candy-cartoon garden stage hosting Doudou, the 5x7 defense lawn, cottage, trees, and battle rigs.
 */
export class GardenStage {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 120);
  private doudou = new DoudouRig();
  private trees: THREE.Group[] = [];
  private clouds: THREE.Group[] = [];
  private battleGroup = new THREE.Group();
  private plants: PlantRig[] = [];
  private monsters: MonsterRig[] = [];
  private sun = new THREE.Mesh();
  private raf = 0;
  private startAt = performance.now();
  private lastAt = performance.now();
  private mode: StageMode = 'lobby';
  private fallbackEl: HTMLDivElement | null = null;
  private destroyed = false;
  private viewWidth = 1280;
  private viewHeight = 720;
  private readonly onContextLost = (e: Event): void => {
    e.preventDefault();
    this.activate2dFallback();
  };

  constructor(private readonly host: HTMLElement, private quality: QualityConfig) {
    this.initScene();
    this.mountRenderer();
    if (!this.fallbackEl) {
      this.loop();
    }
  }

  private initScene(): void {
    this.scene.background = new THREE.Color(0xc4ebfa);
    this.scene.fog = new THREE.Fog(0xd8f3fc, 22, 58);

    const hemi = new THREE.HemisphereLight(0xfff9e6, 0x7fd25c, 1.12);
    const dir = new THREE.DirectionalLight(0xfff3d4, 1.15);
    dir.position.set(10, 16, 10);
    dir.castShadow = this.quality.shadows;
    if (this.quality.shadows) {
      dir.shadow.mapSize.set(1024, 1024);
      dir.shadow.camera.left = -14;
      dir.shadow.camera.right = 14;
      dir.shadow.camera.top = 12;
      dir.shadow.camera.bottom = -12;
      dir.shadow.camera.near = 1;
      dir.shadow.camera.far = 45;
      dir.shadow.camera.updateProjectionMatrix();
    }
    this.scene.add(hemi, dir);

    // Sunny lawn plane + 5x7 defense grid tiles
    const meadow = new THREE.Mesh(new THREE.PlaneGeometry(54, 34), toonMat(0x6dd24d));
    meadow.rotation.x = -Math.PI / 2;
    meadow.receiveShadow = this.quality.shadows;
    this.scene.add(meadow);

    for (let r = 0; r < 5; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const tile = new THREE.Mesh(
          new THREE.BoxGeometry(1.72, 0.12, 1.72),
          toonMat((r + c) % 2 === 0 ? 0x7ae258 : 0x5cc540)
        );
        tile.position.set(-4.2 + c * 1.8, 0.02, -3.6 + r * 1.8);
        tile.receiveShadow = this.quality.shadows;
        this.scene.add(tile);
      }
    }

    // White wooden picket fence
    const fenceMat = toonMat(0xfffaf0);
    for (let i = -12; i <= 12; i += 1.4) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.1, 0.14), fenceMat);
      post.position.set(i, 0.55, -5.6);
      this.scene.add(post);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(26, 0.16, 0.1), fenceMat);
    rail.position.set(0, 0.72, -5.6);
    this.scene.add(rail);

    // Red-roofed cottage with door, window & chimney
    const cottage = this.buildCottage();
    cottage.position.set(-9.5, 0, -4.6);
    cottage.rotation.y = 0.25;
    setCastShadow(cottage, this.quality.shadows);
    this.scene.add(cottage);

    // Lawn flower tufts scattered outside the defense grid
    const flowerSpecs: Array<[number, number, number]> = [
      [-6.4, -0.4, 0xff8fb1],
      [-7.4, 3.8, 0xffe066],
      [-3.8, 5.4, 0xffffff],
      [2.6, 5.5, 0xff9ec4],
      [7.8, 4.9, 0xffe066],
      [9.4, -1.8, 0xff8fb1],
      [8.4, 2.2, 0xffffff],
    ];
    for (const [x, z, petalColor] of flowerSpecs) {
      const tuft = this.buildFlowerTuft(petalColor);
      tuft.position.set(x, 0, z);
      this.scene.add(tuft);
    }

    // Fluffy layered cartoon trees
    const treePositions: Array<[number, number, number]> = [
      [-6.8, 0, -7.2],
      [-2.2, 0, -8.5],
      [3.4, 0, -7.6],
      [8.6, 0, -6.8],
      [11.2, 0, -3.5],
    ];
    for (const [x, y, z] of treePositions) {
      const tree = this.buildFluffyTree();
      tree.position.set(x, y, z);
      setCastShadow(tree, this.quality.shadows);
      this.trees.push(tree);
      this.scene.add(tree);
    }

    // Warm sun and drifting clouds
    this.sun = new THREE.Mesh(
      new THREE.SphereGeometry(1.3, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xffdf6b })
    );
    this.sun.position.set(8.5, 8.8, -14);
    this.scene.add(this.sun);

    for (let i = 0; i < 4; i += 1) {
      const cloud = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const m1 = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), mat);
      const m2 = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 10), mat);
      m2.position.set(0.8, -0.15, 0);
      const m3 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), mat);
      m3.position.set(-0.75, -0.18, 0);
      cloud.add(m1, m2, m3);
      cloud.position.set(-10 + i * 6.5, 7.2 + (i % 2) * 0.9, -15);
      this.clouds.push(cloud);
      this.scene.add(cloud);
    }

    this.doudou.group.position.set(-6.0, 0, 1.8);
    this.doudou.group.rotation.y = 0.45;
    this.applyCharacterShadow(this.doudou.group, 0.5);
    this.scene.add(this.doudou.group);
    this.scene.add(this.battleGroup);
    this.applyCameraForMode();
  }

  private buildCottage(): THREE.Group {
    const house = new THREE.Group();
    const walls = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.5, 3.2), toonMat(0xfff2dc));
    walls.position.y = 1.25;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.6, 4), toonMat(0xef6c57));
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 3.25;

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.0, 0.55), toonMat(0xd96b52));
    chimney.position.set(0.85, 3.4, -0.55);

    // Cute wooden door + round top arch + golden knob
    const doorMat = toonMat(0xa9693d);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.35, 0.14), doorMat);
    door.position.set(-0.48, 0.68, 1.62);
    const doorArch = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.14, 12), doorMat);
    doorArch.rotation.x = Math.PI / 2;
    doorArch.position.set(-0.48, 1.35, 1.62);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), toonMat(0xffd24c));
    knob.position.set(-0.18, 0.72, 1.71);

    // Sky-blue window + cream frame sill
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.14), toonMat(0xfffaf0));
    winFrame.position.set(0.88, 1.38, 1.6);
    const winPane = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.64, 0.16), toonMat(0x8be0ff));
    winPane.position.set(0.88, 1.38, 1.62);

    house.add(walls, roof, chimney, door, doorArch, knob, winFrame, winPane);
    return house;
  }

  private buildFlowerTuft(petalColor: number): THREE.Group {
    const tuft = new THREE.Group();
    const grassMat = toonMat(0x47b53c);
    for (let i = 0; i < 3; i += 1) {
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 6), grassMat);
      blade.position.set((i - 1) * 0.12, 0.15, (i % 2) * 0.08);
      blade.rotation.z = (i - 1) * 0.25;
      tuft.add(blade);
    }

    const blossomMat = toonMat(petalColor);
    const center = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), toonMat(0xffd24c));
    center.position.set(0, 0.34, 0.04);
    tuft.add(center);

    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), blossomMat);
      petal.position.set(Math.cos(a) * 0.11, 0.34, 0.04 + Math.sin(a) * 0.11);
      tuft.add(petal);
    }
    return tuft;
  }

  private buildFluffyTree(): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 2.2, 10), toonMat(0x9a623c));
    trunk.position.y = 1.1;
    const leafMat = toonMat(0x52bd48);
    const leafTop = toonMat(0x7be064);
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.35, 14, 12), leafMat);
    c1.position.set(0, 2.7, 0);
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), leafTop);
    c2.position.set(0.75, 3.2, 0.25);
    const c3 = new THREE.Mesh(new THREE.SphereGeometry(0.88, 12, 10), leafMat);
    c3.position.set(-0.7, 3.05, -0.15);
    g.add(trunk, c1, c2, c3);
    return g;
  }

  private applyCharacterShadow(group: THREE.Group, blobRadius: number): void {
    setCastShadow(group, this.quality.shadows);
    if (!this.quality.shadows) {
      attachBlobShadow(group, blobRadius);
    }
  }

  private mountRenderer(): void {
    this.viewWidth = this.host.clientWidth || 1280;
    this.viewHeight = this.host.clientHeight || 720;
    this.camera.aspect = Math.max(0.5, this.viewWidth / Math.max(1, this.viewHeight));
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    try {
      const r = new THREE.WebGLRenderer({
        antialias: this.quality.tier === 'high',
        alpha: false,
        powerPreference: 'high-performance',
      });
      r.shadowMap.enabled = this.quality.shadows;
      r.setPixelRatio(this.quality.dpr);
      r.setSize(this.viewWidth, this.viewHeight);
      r.domElement.className = 'quest-webgl-canvas';
      r.domElement.addEventListener('webglcontextlost', this.onContextLost);
      this.host.appendChild(r.domElement);
      this.renderer = r;
    } catch {
      this.activate2dFallback();
    }
  }

  private activate2dFallback(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.renderer) {
      this.renderer.domElement.style.display = 'none';
    }
    if (this.fallbackEl) return;
    const div = document.createElement('div');
    div.className = 'quest-2d-fallback';
    this.host.appendChild(div);
    this.fallbackEl = div;
  }

  setMode(mode: StageMode): void {
    this.mode = mode;
    this.doudou.group.visible = mode !== 'backdrop';
    this.applyCameraForMode();
  }

  private applyCameraForMode(): void {
    if (this.mode === 'defense') {
      this.camera.position.set(1.0, 9.6, 11.4);
      this.camera.lookAt(1.0, 0.6, 0);
      this.doudou.group.position.set(-6.0, 0, 2.4);
    } else {
      this.camera.position.set(0, 5.2, 11.5);
      this.camera.lookAt(0, 1.4, -2.0);
      this.doudou.group.position.set(-5.8, 0, 2.0);
    }
    this.camera.updateMatrixWorld();
  }

  setDoudouMood(mood: MascotMood, sec = 1.6): void {
    this.doudou.setMood(mood, sec);
  }

  lookAtNormalized(nx: number, ny: number): void {
    this.doudou.lookAt(nx, ny);
  }

  getDefenseGridCoords(lane: number, col: number): { x: number; y: number; z: number } {
    return { x: -4.2 + col * 1.8, y: 0.15, z: -3.6 + lane * 1.8 };
  }

  projectToScreen(worldPos: { x: number; y: number; z: number }): Point2D {
    const v = new THREE.Vector3(worldPos.x, worldPos.y, worldPos.z).project(this.camera);
    return {
      x: ((v.x + 1) / 2) * this.viewWidth,
      y: ((1 - v.y) / 2) * this.viewHeight,
    };
  }

  spawnPlant(lane: number, col: number, variant: PlantVariant): PlantRig {
    const p = new PlantRig(variant);
    const pos = this.getDefenseGridCoords(lane, col);
    p.group.position.set(pos.x, pos.y, pos.z);
    this.applyCharacterShadow(p.group, 0.44);
    this.battleGroup.add(p.group);
    this.plants.push(p);
    return p;
  }

  spawnMonster(lane: number, variant: MonsterVariant): MonsterRig {
    const m = new MonsterRig(variant);
    const pos = this.getDefenseGridCoords(lane, 6);
    m.group.position.set(pos.x + 1.6, pos.y, pos.z);
    this.applyCharacterShadow(m.group, 0.48);
    this.battleGroup.add(m.group);
    this.monsters.push(m);
    return m;
  }

  removeMonster(m: MonsterRig): void {
    this.battleGroup.remove(m.group);
    disposeObjectTree(m.group);
    this.monsters = this.monsters.filter((x) => x !== m);
  }

  clearBattleActors(): void {
    while (this.battleGroup.children.length > 0) {
      const child = this.battleGroup.children[0];
      this.battleGroup.remove(child);
      disposeObjectTree(child);
    }
    this.plants = [];
    this.monsters = [];
  }

  resize(w: number, h: number): void {
    this.viewWidth = Math.max(1, w);
    this.viewHeight = Math.max(1, h);
    this.camera.aspect = Math.max(0.5, this.viewWidth / this.viewHeight);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.renderer?.setSize(this.viewWidth, this.viewHeight);
  }

  private loop = (): void => {
    if (this.destroyed || this.fallbackEl) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.08, (now - this.lastAt) / 1000);
    const elapsed = (now - this.startAt) / 1000;
    this.lastAt = now;

    this.doudou.update(dt, elapsed);
    this.plants.forEach((p) => p.update(dt, elapsed));
    this.monsters.forEach((m) => m.update(dt, elapsed));
    this.trees.forEach((t, i) => {
      t.rotation.z = Math.sin(elapsed * 1.1 + i) * 0.025;
    });
    this.clouds.forEach((c, i) => {
      c.position.x += dt * (0.28 + i * 0.05);
      if (c.position.x > 16) c.position.x = -16;
    });
    const sunScale = 1 + Math.sin(elapsed * 2) * 0.04;
    this.sun.scale.set(sunScale, sunScale, sunScale);

    this.renderer?.render(this.scene, this.camera);
  };

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.clearBattleActors();
    disposeObjectTree(this.scene);
    this.scene.clear();
    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.fallbackEl?.remove();
    this.fallbackEl = null;
    this.trees = [];
    this.clouds = [];
  }
}
