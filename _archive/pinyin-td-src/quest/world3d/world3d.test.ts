import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { resolveQualityProfile } from './QualityProfile';
import { attachBlobShadow, createToonGradientMap, DoudouRig, MonsterRig, PlantRig } from './CharacterRig';
import { GardenStage } from './GardenStage';

describe('QualityProfile', () => {
  it('selects TV profile on Capacitor or low measured FPS', () => {
    const tv = resolveQualityProfile('auto', { isCapacitor: true, width: 1280 });
    expect(tv.tier).toBe('tv');
    expect(tv.shadows).toBe(false);
    expect(tv.lowPowerCam).toBe(true);
    expect(tv.dpr).toBe(0.85);

    const lowFps = resolveQualityProfile('auto', { isCapacitor: false, measuredFps: 20 });
    expect(lowFps.tier).toBe('tv');
    expect(lowFps.cameraFps).toBe(15);

    const pc = resolveQualityProfile('auto', { isCapacitor: false, width: 1920, devicePixelRatio: 2 });
    expect(pc.tier).toBe('high');
    expect(pc.shadows).toBe(true);
    expect(pc.dpr).toBeLessThanOrEqual(2);
    expect(pc.dpr).toBeGreaterThanOrEqual(1);
  });

  it('respects explicit override mode and clamps DPR', () => {
    expect(resolveQualityProfile('tv', { isCapacitor: false }).tier).toBe('tv');
    const high = resolveQualityProfile('high', { isCapacitor: true, devicePixelRatio: 3 });
    expect(high.tier).toBe('high');
    expect(high.dpr).toBe(2);
  });

  it('detects SmartTV userAgent when explicit override is auto', () => {
    const origNav = navigator.userAgent;
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Linux; Android 11; Android TV)',
      configurable: true,
    });
    try {
      expect(resolveQualityProfile('auto').tier).toBe('tv');
    } finally {
      Object.defineProperty(navigator, 'userAgent', { value: origNav, configurable: true });
    }
  });
});

describe('3D CharacterRigs', () => {
  it('creates a cached 3x1 NearestFilter toon gradient map', () => {
    const gradA = createToonGradientMap();
    const gradB = createToonGradientMap();
    expect(gradA).toBe(gradB);
    expect(gradA).toBeInstanceOf(THREE.DataTexture);
    expect(gradA.minFilter).toBe(THREE.NearestFilter);
    expect(gradA.magFilter).toBe(THREE.NearestFilter);
    expect(gradA.image.width).toBe(3);
    expect(gradA.image.height).toBe(1);
  });

  it('constructs and updates Doudou, PlantRig, and MonsterRig without WebGL context', () => {
    const doudou = new DoudouRig();
    const shadow = attachBlobShadow(doudou.group, 0.5);
    doudou.setMood('happy', 1.2);
    doudou.lookAt(0.8, 0.2);
    doudou.update(0.016, 1.2);
    const visualRoot = doudou.group.children.find((c) => c instanceof THREE.Group) as THREE.Group;
    expect(visualRoot).toBeDefined();
    expect(visualRoot.children.length).toBeGreaterThan(2);
    // Keep outer group & blob shadow grounded at y=0 while visualRoot bounces
    expect(doudou.group.position.y).toBe(0);
    expect(shadow.position.y).toBeCloseTo(0.015);
    expect(visualRoot.position.y).toBeGreaterThan(0);

    // After durationSec elapses, Doudou settles back to idle breathing
    doudou.update(1.5, 0);
    expect(doudou.group.position.y).toBe(0);
    expect(visualRoot.position.y).toBeCloseTo(0);

    // Talk mood produces lively bounce on visualRoot and head nod
    doudou.setMood('talk', 1.0);
    doudou.update(0.016, Math.PI / 24);
    expect(doudou.group.position.y).toBe(0);
    expect(visualRoot.position.y).toBeGreaterThan(0);
    const head = visualRoot.children.find((c) => c instanceof THREE.Group) as THREE.Group;
    expect(Math.abs(head.rotation.x)).toBeGreaterThan(0.05);

    const variants: Array<'pea' | 'sun' | 'cat' | 'splash'> = ['pea', 'sun', 'cat', 'splash'];
    for (const variant of variants) {
      const plant = new PlantRig(variant);
      plant.firePulse();
      plant.update(0.016, 2.0);
      expect(plant.group.children.length).toBeGreaterThan(1);
    }

    const melon = new MonsterRig('melon');
    melon.hitReaction();
    melon.update(0.016, 2.0);
    expect(melon.group.children.length).toBeGreaterThan(0);

    const bucket = new MonsterRig('bucket');
    bucket.update(0.016, 2.0);
    expect(bucket.group.children.length).toBeGreaterThan(0);
  });

  it('includes white eye-shine dots on Doudou, PlantRig, and MonsterRig', () => {
    const countWhiteMeshes = (root: THREE.Object3D): number => {
      let count = 0;
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.Material) {
          const mat = obj.material as THREE.MeshToonMaterial | THREE.MeshBasicMaterial;
          if ('color' in mat && mat.color.getHex() === 0xffffff) {
            count += 1;
          }
        }
      });
      return count;
    };

    expect(countWhiteMeshes(new DoudouRig().group)).toBeGreaterThanOrEqual(2);
    expect(countWhiteMeshes(new PlantRig('pea').group)).toBeGreaterThanOrEqual(2);
    expect(countWhiteMeshes(new MonsterRig('melon').group)).toBeGreaterThanOrEqual(2);
  });
});

describe('GardenStage', () => {
  const stages: GardenStage[] = [];

  afterEach(() => {
    while (stages.length > 0) {
      stages.pop()?.destroy();
    }
    vi.restoreAllMocks();
  });

  it('falls back safely in jsdom, manages actors, projects coords, and cleans up on destroy', () => {
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientWidth', { value: 1280, configurable: true });
    Object.defineProperty(host, 'clientHeight', { value: 720, configurable: true });
    document.body.appendChild(host);

    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');
    const quality = resolveQualityProfile('tv', { isCapacitor: true });
    const stage = new GardenStage(host, quality);
    stages.push(stage);

    // WebGLRenderer fails in jsdom -> 2D fallback element mounted and no active 60fps loop
    expect(host.querySelector('.quest-2d-fallback')).not.toBeNull();
    expect(rafSpy).not.toHaveBeenCalled();

    stage.setMode('defense');
    stage.setDoudouMood('celebrate', 1.5);
    stage.lookAtNormalized(0.75, 0.25);
    stage.resize(1920, 1080);

    const gridPos = stage.getDefenseGridCoords(2, 3);
    expect(gridPos.y).toBeCloseTo(0.15);
    const screen1080 = stage.projectToScreen(gridPos);
    expect(Number.isFinite(screen1080.x)).toBe(true);
    expect(Number.isFinite(screen1080.y)).toBe(true);
    // Changing resize dimensions updates projectToScreen output even if host.clientWidth is fixed
    stage.resize(800, 600);
    const screen600 = stage.projectToScreen(gridPos);
    expect(screen600.x).not.toBeCloseTo(screen1080.x);

    const plant = stage.spawnPlant(1, 2, 'sun');
    const monster = stage.spawnMonster(1, 'bucket');
    expect(plant.group.parent).not.toBeNull();
    expect(monster.group.parent).not.toBeNull();
    // TV tier disables castShadow and attaches grounded blob-shadow discs
    for (const rigGroup of [plant.group, monster.group]) {
      let hasBlobShadow = false;
      rigGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          expect(obj.castShadow).toBe(false);
          if (obj.geometry instanceof THREE.CircleGeometry) hasBlobShadow = true;
        }
      });
      expect(hasBlobShadow).toBe(true);
    }

    stage.removeMonster(monster);
    expect(monster.group.parent).toBeNull();

    stage.clearBattleActors();
    expect(plant.group.parent).toBeNull();

    stage.setMode('backdrop');
    const geoDisposeSpy = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
    const matDisposeSpy = vi.spyOn(THREE.Material.prototype, 'dispose');
    stage.destroy();
    stage.destroy(); // idempotent
    expect(geoDisposeSpy).toHaveBeenCalled();
    expect(matDisposeSpy).toHaveBeenCalled();
    expect(host.querySelector('.quest-2d-fallback')).toBeNull();

    host.remove();
  });

  it('configures shadow map frustum and castShadow on high tier, and stops RAF on webglcontextlost', () => {
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientWidth', { value: 1920, configurable: true });
    Object.defineProperty(host, 'clientHeight', { value: 1080, configurable: true });
    document.body.appendChild(host);

    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 42);
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame');
    const highQuality = resolveQualityProfile('high', { isCapacitor: false, devicePixelRatio: 2 });
    const stage = new GardenStage(host, highQuality);
    stages.push(stage);

    const plant = stage.spawnPlant(0, 0, 'pea');
    const monster = stage.spawnMonster(0, 'melon');
    let plantCastsShadow = false;
    plant.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.castShadow) plantCastsShadow = true;
    });
    let monsterCastsShadow = false;
    monster.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.castShadow) monsterCastsShadow = true;
    });
    expect(plantCastsShadow).toBe(true);
    expect(monsterCastsShadow).toBe(true);

    // Inspect internal scene DirectionalLight shadow frustum & Doudou/props castShadow
    const internalScene = (stage as unknown as { scene: THREE.Scene }).scene;
    let dirLight: THREE.DirectionalLight | null = null;
    let castShadowMeshCount = 0;
    internalScene.traverse((obj) => {
      if (obj instanceof THREE.DirectionalLight) dirLight = obj;
      if (obj instanceof THREE.Mesh && obj.castShadow) castShadowMeshCount += 1;
    });
    expect(castShadowMeshCount).toBeGreaterThan(20);
    expect(dirLight).not.toBeNull();
    expect(dirLight!.castShadow).toBe(true);
    expect(dirLight!.shadow.mapSize.x).toBe(1024);
    expect(dirLight!.shadow.mapSize.y).toBe(1024);
    expect(dirLight!.shadow.camera.left).toBe(-14);
    expect(dirLight!.shadow.camera.right).toBe(14);
    expect(dirLight!.shadow.camera.top).toBe(12);
    expect(dirLight!.shadow.camera.bottom).toBe(-12);
    expect(dirLight!.shadow.camera.near).toBe(1);
    expect(dirLight!.shadow.camera.far).toBe(45);

    // Simulate active RAF + webglcontextlost cancellation path
    (stage as unknown as { raf: number }).raf = 42;
    (stage as unknown as { onContextLost: (e: Event) => void }).onContextLost(new Event('webglcontextlost'));
    expect(cancelSpy).toHaveBeenCalledWith(42);
    expect((stage as unknown as { raf: number }).raf).toBe(0);
    // Calling loop() after fallback does not schedule another RAF
    const callsBefore = rafSpy.mock.calls.length;
    (stage as unknown as { loop: () => void }).loop();
    expect(rafSpy.mock.calls.length).toBe(callsBefore);

    stage.destroy();
    host.remove();
  });
});
