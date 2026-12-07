import * as THREE from 'three';

export type MascotMood = 'idle' | 'happy' | 'curious' | 'talk' | 'celebrate';
export type PlantVariant = 'pea' | 'sun' | 'cat' | 'splash';
export type MonsterVariant = 'melon' | 'bucket';

let sharedGrad: THREE.DataTexture | null = null;

/**
 * Shared 3-band NearestFilter toon gradient ramp for warm candy-cartoon shading.
 */
export function createToonGradientMap(): THREE.DataTexture {
  if (sharedGrad) return sharedGrad;
  const data = new Uint8Array([
    158, 158, 158, 255,
    220, 220, 220, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  sharedGrad = tex;
  return tex;
}

export function toonMat(color: number): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap: createToonGradientMap() });
}

/**
 * Dispose all BufferGeometries and Materials beneath an Object3D subtree.
 * Note: Three.js material.dispose() does not dispose textures, preserving sharedGrad.
 */
export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry?.dispose();
    if (Array.isArray(node.material)) {
      for (const mat of node.material) mat.dispose();
    } else {
      node.material?.dispose();
    }
  });
}

/**
 * Enable or disable castShadow on all Mesh descendants in a subtree.
 */
export function setCastShadow(root: THREE.Object3D, castShadow: boolean): void {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = castShadow;
    }
  });
}

/**
 * Attach a lightweight grounded blob-shadow disc for low-power / TV tiers without shadow maps.
 */
export function attachBlobShadow(root: THREE.Group, radius = 0.45): THREE.Mesh {
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 16),
    new THREE.MeshBasicMaterial({
      color: 0x2c6e24,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  shadow.castShadow = false;
  shadow.receiveShadow = false;
  root.add(shadow);
  return shadow;
}

function createCartoonEye(
  radius: number,
  irisMat: THREE.Material,
  shineMat: THREE.Material
): THREE.Group {
  const eyeGroup = new THREE.Group();
  const iris = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), irisMat);
  const shine = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.36, 8, 6), shineMat);
  shine.position.set(radius * 0.34, radius * 0.36, radius * 0.78);
  eyeGroup.add(iris, shine);
  return eyeGroup;
}

/**
 * Fox mascot Doudou rig with breathing, blinking, tail wagging, and expressive mood reactions.
 */
export class DoudouRig {
  readonly group = new THREE.Group();
  private visualRoot = new THREE.Group();
  private head = new THREE.Group();
  private tailGroup = new THREE.Group();
  private armL: THREE.Mesh;
  private armR: THREE.Mesh;
  private eyeL: THREE.Group;
  private eyeR: THREE.Group;
  private mood: MascotMood = 'idle';
  private moodRemaining = 0;
  private lookYaw = 0;
  private lookPitch = 0;

  constructor() {
    const orange = toonMat(0xf58a42);
    const cream = toonMat(0xfff5e0);
    const cocoa = toonMat(0x462f24);
    const blush = toonMat(0xff969a);
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.44, 6, 14), orange);
    body.position.y = 0.65;
    this.visualRoot.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), cream);
    belly.scale.set(0.95, 1.15, 0.6);
    belly.position.set(0, 0.65, 0.25);
    this.visualRoot.add(belly);

    // Cute rounded paws
    const pawGeo = new THREE.SphereGeometry(0.14, 10, 8);
    const pawL = new THREE.Mesh(pawGeo, cream);
    pawL.scale.set(1.0, 0.65, 1.3);
    pawL.position.set(-0.2, 0.11, 0.14);
    const pawR = pawL.clone();
    pawR.position.x = 0.2;
    this.visualRoot.add(pawL, pawR);

    // Head, ears, cheeks, eyes & shine dots
    this.head.position.set(0, 1.38, 0);
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.52, 18, 14), orange);
    cranium.scale.set(1.06, 0.94, 0.96);
    this.head.add(cranium);

    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 12), cream);
    cheek.scale.set(1.15, 0.65, 0.72);
    cheek.position.set(0, -0.14, 0.22);
    this.head.add(cheek);

    const earGeo = new THREE.ConeGeometry(0.2, 0.44, 10);
    const innerEarGeo = new THREE.ConeGeometry(0.11, 0.28, 8);
    const earL = new THREE.Mesh(earGeo, orange);
    earL.position.set(-0.32, 0.5, 0);
    earL.rotation.z = 0.28;
    const innerL = new THREE.Mesh(innerEarGeo, cream);
    innerL.position.set(-0.31, 0.47, 0.08);
    innerL.rotation.z = 0.28;

    const earR = new THREE.Mesh(earGeo, orange);
    earR.position.set(0.32, 0.5, 0);
    earR.rotation.z = -0.28;
    const innerR = new THREE.Mesh(innerEarGeo, cream);
    innerR.position.set(0.31, 0.47, 0.08);
    innerR.rotation.z = -0.28;
    this.head.add(earL, innerL, earR, innerR);

    this.eyeL = createCartoonEye(0.08, cocoa, shineMat);
    this.eyeL.position.set(-0.2, 0.05, 0.47);
    this.eyeR = createCartoonEye(0.08, cocoa, shineMat);
    this.eyeR.position.set(0.2, 0.05, 0.47);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), cocoa);
    nose.position.set(0, -0.07, 0.52);

    const blushGeo = new THREE.SphereGeometry(0.09, 8, 8);
    const bL = new THREE.Mesh(blushGeo, blush);
    bL.scale.set(1.2, 0.7, 0.4);
    bL.position.set(-0.32, -0.08, 0.41);
    const bR = bL.clone();
    bR.position.x = 0.32;

    this.head.add(this.eyeL, this.eyeR, nose, bL, bR);
    this.visualRoot.add(this.head);

    const armGeo = new THREE.CapsuleGeometry(0.11, 0.28, 4, 8);
    this.armL = new THREE.Mesh(armGeo, orange);
    this.armL.position.set(-0.48, 0.78, 0.08);
    this.armL.rotation.z = 0.5;
    this.armR = new THREE.Mesh(armGeo, orange);
    this.armR.position.set(0.48, 0.78, 0.08);
    this.armR.rotation.z = -0.5;
    this.visualRoot.add(this.armL, this.armR);

    // Fluffy fox tail with cream tip
    const tailBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.46, 5, 10), orange);
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), cream);
    tailTip.position.set(0, 0.28, 0);
    this.tailGroup.add(tailBody, tailTip);
    this.tailGroup.position.set(-0.38, 0.48, -0.34);
    this.tailGroup.rotation.set(-0.5, 0, 0.65);
    this.visualRoot.add(this.tailGroup);
    this.group.add(this.visualRoot);
  }

  setMood(mood: MascotMood, durationSec = 1.6): void {
    this.mood = mood;
    this.moodRemaining = Math.max(0, durationSec);
  }

  lookAt(nx: number, ny: number): void {
    this.lookYaw = THREE.MathUtils.lerp(this.lookYaw, (nx - 0.5) * 0.42, 0.16);
    this.lookPitch = THREE.MathUtils.lerp(this.lookPitch, (ny - 0.5) * 0.22, 0.16);
    this.head.rotation.y = this.lookYaw;
    this.head.rotation.x = this.lookPitch;
  }

  update(dt: number, elapsed: number): void {
    if (this.mood !== 'idle') {
      this.moodRemaining -= dt;
      if (this.moodRemaining <= 0) this.mood = 'idle';
    }

    const breathe = Math.sin(elapsed * 2.3) * 0.04;
    this.visualRoot.position.y =
      this.mood === 'celebrate' || this.mood === 'happy'
        ? Math.abs(Math.sin(elapsed * 7)) * 0.26
        : this.mood === 'talk'
          ? Math.abs(Math.sin(elapsed * 9)) * 0.09
          : breathe;

    this.tailGroup.rotation.z = 0.65 + Math.sin(elapsed * 4.5) * 0.22;
    this.armR.rotation.z =
      this.mood === 'happy' || this.mood === 'celebrate'
        ? -1.4 + Math.sin(elapsed * 10) * 0.35
        : this.mood === 'talk'
          ? -0.75 + Math.sin(elapsed * 8) * 0.18
          : -0.5 + Math.sin(elapsed * 2.3) * 0.08;

    const blink = Math.sin(elapsed * 1.4) > 0.96 ? 0.15 : 1;
    this.eyeL.scale.y = blink;
    this.eyeR.scale.y = blink;
    const talkNod = this.mood === 'talk' ? Math.sin(elapsed * 12) * 0.11 : 0;
    this.head.rotation.y = this.lookYaw;
    this.head.rotation.x = this.lookPitch + talkNod;
    this.head.rotation.z = this.mood === 'curious' ? 0.22 : Math.sin(elapsed * 1.5) * 0.04;
  }
}

/**
 * Defender plant rig supporting pea, sunflower, cat-tail, and splash variants.
 */
export class PlantRig {
  readonly group = new THREE.Group();
  private head = new THREE.Group();
  private pulse = 0;

  constructor(variant: PlantVariant) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.32, 12), toonMat(0xd9864c));
    pot.position.y = 0.18;
    const potRim = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.38, 0.09, 12), toonMat(0xea9b60));
    potRim.position.y = 0.34;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.5, 8), toonMat(0x5ec24e));
    stem.position.y = 0.54;
    this.group.add(pot, potRim, stem);

    this.head.position.set(0, 0.92, 0);
    let eyeZ = 0.34;
    if (variant === 'sun') {
      const face = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), toonMat(0xffc940));
      face.scale.set(1, 1, 0.72);
      const petalMat = toonMat(0xffeb66);
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), petalMat);
        petal.position.set(Math.cos(a) * 0.38, Math.sin(a) * 0.38, -0.05);
        this.head.add(petal);
      }
      this.head.add(face);
      eyeZ = 0.24;
    } else if (variant === 'cat') {
      const catColor = toonMat(0xf5b35d);
      const innerColor = toonMat(0xffb3ba);
      const catHead = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), catColor);
      const earGeo = new THREE.ConeGeometry(0.13, 0.24, 8);
      const innerGeo = new THREE.ConeGeometry(0.07, 0.15, 8);
      const earL = new THREE.Mesh(earGeo, catColor);
      earL.position.set(-0.22, 0.35, 0);
      const earR = earL.clone();
      earR.position.x = 0.22;
      const inL = new THREE.Mesh(innerGeo, innerColor);
      inL.position.set(-0.22, 0.33, 0.06);
      const inR = inL.clone();
      inR.position.x = 0.22;
      this.head.add(catHead, earL, earR, inL, inR);
    } else {
      const color = variant === 'splash' ? 0x58c7f3 : 0x73d957;
      const bulbMat = toonMat(color);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), bulbMat);
      const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.34, 10), bulbMat);
      snout.rotation.z = -Math.PI / 2;
      snout.position.set(0.34, -0.04, 0);
      const leafBack = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 8), toonMat(0x52bd48));
      leafBack.rotation.z = 0.85;
      leafBack.position.set(-0.34, 0.22, 0);
      this.head.add(bulb, snout, leafBack);
    }

    const eyeMat = toonMat(0x2d1e18);
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const eye1 = createCartoonEye(0.055, eyeMat, shineMat);
    eye1.position.set(0.14, 0.12, eyeZ);
    const eye2 = createCartoonEye(0.055, eyeMat, shineMat);
    eye2.position.set(-0.08, 0.12, eyeZ);

    const cheekMat = toonMat(0xff9b9b);
    const blush1 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), cheekMat);
    blush1.scale.set(1.2, 0.7, 0.5);
    blush1.position.set(0.2, 0.02, eyeZ - 0.02);
    const blush2 = blush1.clone();
    blush2.position.x = -0.14;

    this.head.add(eye1, eye2, blush1, blush2);
    this.group.add(this.head);
  }

  firePulse(): void {
    this.pulse = 1;
  }

  update(dt: number, elapsed: number): void {
    this.pulse = Math.max(0, this.pulse - dt * 3.5);
    const s = 1 + this.pulse * 0.24;
    this.head.scale.set(s, 1 / Math.sqrt(s), s);
    this.head.rotation.z = Math.sin(elapsed * 3.2) * 0.08;
  }
}

/**
 * Goofy cartoon monster rig with melon-rind cap or sky-blue bucket hat.
 */
export class MonsterRig {
  readonly group = new THREE.Group();
  private bodyGroup = new THREE.Group();
  private hitSpin = 0;

  constructor(variant: MonsterVariant) {
    const skinMat = toonMat(0x88c468);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.5, 6, 12), skinMat);
    body.position.y = 0.62;
    const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.42, 12), toonMat(0x7366c4));
    shirt.position.y = 0.48;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 14, 12), toonMat(0x9bd676));
    head.position.y = 1.24;

    const hat =
      variant === 'melon'
        ? new THREE.Mesh(
            new THREE.SphereGeometry(0.41, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
            toonMat(0x3ba849)
          )
        : new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 0.42, 12), toonMat(0x4ea8e8));
    hat.position.y = variant === 'melon' ? 1.28 : 1.56;

    const eyeMat = toonMat(0x2d1e18);
    const shineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const eyeL = createCartoonEye(0.065, eyeMat, shineMat);
    eyeL.position.set(-0.14, 1.24, 0.35);
    const eyeR = createCartoonEye(0.065, eyeMat, shineMat);
    eyeR.position.set(0.14, 1.24, 0.35);

    const armGeo = new THREE.CapsuleGeometry(0.09, 0.24, 4, 8);
    const armL = new THREE.Mesh(armGeo, skinMat);
    armL.position.set(-0.42, 0.72, 0.14);
    armL.rotation.set(-0.6, 0, 0.28);
    const armR = new THREE.Mesh(armGeo, skinMat);
    armR.position.set(0.42, 0.72, 0.14);
    armR.rotation.set(-0.6, 0, -0.28);

    this.bodyGroup.add(body, shirt, head, hat, eyeL, eyeR, armL, armR);
    this.group.add(this.bodyGroup);
  }

  hitReaction(): void {
    this.hitSpin = 0.55;
  }

  update(dt: number, elapsed: number): void {
    if (this.hitSpin > 0) {
      this.hitSpin = Math.max(0, this.hitSpin - dt);
      this.bodyGroup.rotation.z = Math.sin(elapsed * 26) * 0.25;
      this.bodyGroup.scale.set(1.12, 0.88, 1.12);
    } else {
      this.bodyGroup.rotation.z = Math.sin(elapsed * 5) * 0.08;
      this.bodyGroup.scale.set(1, 1, 1);
    }
  }
}
