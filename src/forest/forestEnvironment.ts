import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { footpathZAt, groundHeightAt } from './forestDioramaConfig';
import {
  applyDappledGroundShader,
  applyWindAndRimShader,
  createSkyDomeMaterial,
  createValleyMistMaterial,
  createVolumetricGodrayMaterial,
  type GroundDappleUniforms,
  type WindUniforms,
  type WoodlandTextures,
} from './forestShaders';

export interface ForestEnvironment {
  group: THREE.Group;
  skyMat: THREE.ShaderMaterial;
  mistMat: THREE.ShaderMaterial;
  godrayMat: THREE.ShaderMaterial;
  godrayGroup: THREE.Group;
  mushroomCapMat: THREE.MeshStandardMaterial;
  mushroomHaloMat: THREE.SpriteMaterial;
  mountainMats: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Builds a smooth, watertight, organic foliage puff using an indexed SphereGeometry
 * displaced strictly by deterministic spatial waves (never per-vertex rand, so zero cracks).
 */
function createLushCanopyPuffGeo(radius: number, seedOffset: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 22, 16);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const wave =
      Math.sin(nx * 3.1 + seedOffset) * Math.cos(nz * 2.8 - seedOffset * 0.7) * 0.1 +
      Math.sin(ny * 3.7 + nx * 2.2) * 0.06;
    const r = radius * (1.0 + wave);
    // Slightly flatten bottom & widen shoulders like illustrated Ghibli/Firewatch tree crowns
    const yScale = ny < 0 ? 0.7 : 0.88;
    pos.setXYZ(i, nx * r * 1.12, ny * r * yScale, nz * r * 1.04);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a lush, organic scalloped evergreen conifer crown (5 drooping layered bough tiers).
 */
function createConiferCrownGeo(): THREE.BufferGeometry {
  const tiers: THREE.BufferGeometry[] = [];
  const specs = [
    { y: 1.25, r: 1.62, h: 1.85, lobes: 8 },
    { y: 2.15, r: 1.36, h: 1.78, lobes: 7 },
    { y: 3.05, r: 1.08, h: 1.68, lobes: 7 },
    { y: 3.9, r: 0.8, h: 1.54, lobes: 6 },
    { y: 4.72, r: 0.52, h: 1.36, lobes: 6 },
  ];
  for (let ti = 0; ti < specs.length; ti++) {
    const s = specs[ti];
    const cone = new THREE.ConeGeometry(s.r, s.h, 20, 4, false);
    const pos = cone.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.01) {
        const theta = Math.atan2(z, x);
        // 0 at apex, 1 at skirt rim
        const skirt = Math.max(0, Math.min(1, (s.h * 0.5 - y) / s.h));
        const scallop = 1.0 + Math.sin(theta * s.lobes + ti * 1.4) * 0.16 * skirt;
        // Subtle natural bough fullness & gentle downward droop at skirt tips
        const curveOut = 1.0 + Math.sin(skirt * Math.PI) * 0.08;
        const droop = Math.sin(theta * s.lobes + ti * 1.4) * 0.09 * skirt;
        const nx = (x / r) * r * scallop * curveOut;
        const nz = (z / r) * r * scallop * curveOut;
        pos.setXYZ(i, nx, y - droop - skirt * skirt * 0.14, nz);
      }
    }
    cone.translate(0, s.y + s.h * 0.5, 0);
    cone.computeVertexNormals();
    tiers.push(cone);
  }
  const merged = mergeGeometries(tiers, false)!;
  tiers.forEach((t) => t.dispose());
  return merged;
}

/**
 * Builds a soft low curved meadow grass tuft with vertex colors (dark root -> warm sunlit tip).
 */
function createGrassTuftGeo(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  const rootColor = new THREE.Color('#1f3b21');
  const midColor = new THREE.Color('#3f723b');
  const tipColor = new THREE.Color('#6ca04d');
  const tmpColor = new THREE.Color();

  const specs = [
    { angle: 0.1, h: 0.25, w: 0.052, ox: 0.0, oz: 0.0, lean: 0.09 },
    { angle: 1.15, h: 0.22, w: 0.048, ox: 0.045, oz: 0.02, lean: 0.12 },
    { angle: 2.2, h: 0.28, w: 0.052, ox: -0.045, oz: 0.025, lean: 0.11 },
    { angle: 3.3, h: 0.2, w: 0.045, ox: 0.02, oz: -0.04, lean: 0.1 },
    { angle: 4.35, h: 0.26, w: 0.048, ox: -0.03, oz: -0.025, lean: 0.09 },
    { angle: 5.4, h: 0.19, w: 0.044, ox: 0.06, oz: -0.02, lean: 0.13 },
  ];

  for (const s of specs) {
    const plane = new THREE.PlaneGeometry(s.w, s.h, 1, 4);
    const pos = plane.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i) + s.h * 0.5;
      const t = Math.min(1, Math.max(0, y / s.h));
      const taper = Math.pow(Math.max(0, 1.0 - t), 0.78);
      const arch = t * t * s.lean;
      pos.setXYZ(i, x * taper, y, arch);

      if (t < 0.5) tmpColor.copy(rootColor).lerp(midColor, t * 2);
      else tmpColor.copy(midColor).lerp(tipColor, (t - 0.5) * 2);
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }
    plane.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    plane.rotateY(s.angle);
    plane.translate(s.ox, 0, s.oz);
    plane.computeVertexNormals();
    blades.push(plane);
  }
  const merged = mergeGeometries(blades, false)!;
  blades.forEach((b) => b.dispose());
  return merged;
}

/**
 * Builds a graceful 7-frond arching botanical fern rosette with midrib V-crease & vertex colors.
 */
function createFernRosetteGeo(): THREE.BufferGeometry {
  const fronds: THREE.BufferGeometry[] = [];
  const baseCol = new THREE.Color('#1d4227');
  const tipCol = new THREE.Color('#5a924a');
  const tmpCol = new THREE.Color();

  for (let f = 0; f < 7; f++) {
    const angle = (f / 7) * Math.PI * 2 + (f % 2) * 0.14;
    const length = 0.68 + (f % 3) * 0.08;
    const g = new THREE.PlaneGeometry(0.18, length, 2, 7);
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const v = Math.min(1, Math.max(0, (pos.getY(i) + length * 0.5) / length));
      // Slender tapered silhouette with delicate scalloped leaflet wave
      const serration = 1.0 + Math.sin(v * Math.PI * 10) * 0.22;
      const widthScale = Math.pow(Math.sin(v * Math.PI), 0.72) * serration;
      const yOut = Math.sin(v * 2.15) * 0.34 - v * v * 0.08;
      const zOut = v * length * 0.92;
      // Subtle botanical V-fold along midrib
      const vFold = Math.abs(x) * 0.25;
      pos.setXYZ(i, x * widthScale, yOut + vFold, zOut);

      tmpCol.copy(baseCol).lerp(tipCol, v * 0.9);
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.rotateY(angle);
    g.computeVertexNormals();
    fronds.push(g);
  }
  const merged = mergeGeometries(fronds, false)!;
  fronds.forEach((g) => g.dispose());
  return merged;
}

/**
 * Builds a smooth watertight mossy river boulder (no cracked non-indexed faces).
 */
function createSmoothBoulderGeo(radius: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 20, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const warp =
      0.92 +
      Math.sin(nx * 2.7 + nz * 2.1) * 0.1 +
      Math.cos(ny * 3.1 - nx * 1.9) * 0.07;
    const yFlat = ny < 0 ? 0.38 : 0.62;
    pos.setXYZ(i, nx * radius * 1.18 * warp, ny * radius * yFlat * warp, nz * radius * 0.95 * warp);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the complete painterly 3D/2.5D woodland diorama environment.
 */
export function createForestEnvironment(
  textures: WoodlandTextures,
  windUniforms: WindUniforms,
  dappleUniforms: GroundDappleUniforms
): ForestEnvironment {
  const disposables: Array<{ dispose: () => void }> = [];
  const group = new THREE.Group();
  const rand = seededRand(9021);

  // 1. Sky-Dome Gradient Shader
  const skyGeo = new THREE.SphereGeometry(115, 36, 26);
  const skyMat = createSkyDomeMaterial();
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);
  disposables.push(skyGeo, skyMat);

  // 2. Rolling Woodland Terrain with seamlessly blended mossy footpath & animated dappled sunlight
  const terrainGeo = new THREE.PlaneGeometry(92, 68, 84, 60);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(0, 0, -14);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    tPos.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.groundAlbedo,
    bumpMap: textures.groundBump,
    bumpScale: 0.1,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.25,
    color: 0xffffff,
  });
  applyDappledGroundShader(terrainMat, dappleUniforms);
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat);

  // Subtle weathered stepping stones nestled cleanly into the footpath earth
  const stepGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.05, 12);
  stepGeo.scale(1.25, 1, 0.8);
  const stepMat = new THREE.MeshStandardMaterial({
    color: 0x565c55,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  disposables.push(stepGeo, stepMat);
  for (let sx = -6.8; sx <= 6.8; sx += 1.95) {
    const jx = sx + (rand() - 0.5) * 0.25;
    const jz = footpathZAt(jx) + (rand() - 0.5) * 0.18;
    const st = new THREE.Mesh(stepGeo, stepMat);
    st.position.set(jx, groundHeightAt(jx, jz) + 0.004, jz);
    st.rotation.y = rand() * Math.PI;
    st.scale.setScalar(0.66 + rand() * 0.32);
    st.receiveShadow = true;
    group.add(st);
  }

  // 3. Four Layered Firewatch & Alto-Inspired Mountain Ridges + Valley Mist Veils
  const mountainMats: THREE.MeshStandardMaterial[] = [];
  const ridgeConfigs = [
    { z: -31, width: 108, height: 12.5, amp: 3.4, baseColor: 0x22464b, seed: 7, treed: true },
    { z: -45, width: 128, height: 17.5, amp: 5.4, baseColor: 0x2f5a63, seed: 16, treed: false },
    { z: -63, width: 156, height: 24.0, amp: 7.8, baseColor: 0x426f7e, seed: 28, treed: false },
    { z: -84, width: 192, height: 31.0, amp: 10.6, baseColor: 0x5c899c, seed: 41, treed: false },
  ];

  for (const rc of ridgeConfigs) {
    const geo = new THREE.PlaneGeometry(rc.width, rc.height, 128, 6);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const topMask = Math.max(0, (y + rc.height * 0.5) / rc.height);
      const valleyDip = Math.exp(-(x * x) / 310) * rc.amp * 0.45;
      const treeCrest = rc.treed
        ? (Math.sin(x * 1.45 + rc.seed) * 0.24 + Math.cos(x * 2.8 - rc.seed) * 0.14) * topMask
        : 0;
      const crest =
        Math.sin(x * 0.08 + rc.seed) * rc.amp * 0.52 +
        Math.cos(x * 0.175 - rc.seed * 0.7) * rc.amp * 0.28 +
        Math.sin(x * 0.39 + rc.seed * 1.3) * rc.amp * 0.14 -
        valleyDip +
        treeCrest;
      pos.setY(i, y + crest * topMask);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: rc.baseColor,
      roughness: 1.0,
      metalness: 0.0,
      envMapIntensity: 0.06,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, rc.height * 0.3 - 2.4, rc.z);
    group.add(mesh);
    mountainMats.push(mat);
    disposables.push(geo, mat);
  }

  // Drifting Valley Mist Veils for crisp Firewatch aerial separation
  const mistMat = createValleyMistMaterial();
  const mistGeoNear = new THREE.PlaneGeometry(118, 9.0);
  const mistGeoFar = new THREE.PlaneGeometry(152, 11.5);
  const mistNear = new THREE.Mesh(mistGeoNear, mistMat);
  mistNear.position.set(0, 1.95, -27.5);
  const mistFar = new THREE.Mesh(mistGeoFar, mistMat);
  mistFar.position.set(0, 3.15, -40.5);
  group.add(mistNear, mistFar);
  disposables.push(mistMat, mistGeoNear, mistGeoFar);

  // 4. Lush Composite Hero Ancient Oaks & Silver Birches framing the glade
  const oakBarkMat = new THREE.MeshStandardMaterial({
    map: textures.barkAlbedo,
    bumpMap: textures.barkBump,
    bumpScale: 0.14,
    roughness: 0.94,
    envMapIntensity: 0.22,
    color: 0xffffff,
  });
  const birchBarkMat = new THREE.MeshToonMaterial({
    map: textures.birchAlbedo,
    gradientMap: textures.toonGradient,
    color: 0xe4e0d6,
  });
  const oakCanopyDeepMat = new THREE.MeshToonMaterial({
    color: 0x2b5f35,
    gradientMap: textures.toonGradient,
  });
  const oakCanopyMat = new THREE.MeshToonMaterial({
    color: 0x3b7a42,
    gradientMap: textures.toonGradient,
  });
  const oakCanopyLightMat = new THREE.MeshToonMaterial({
    color: 0x569449,
    gradientMap: textures.toonGradient,
  });
  applyWindAndRimShader(oakCanopyDeepMat, windUniforms, {
    minY: -0.9,
    maxY: 2.2,
    swayScale: 0.2,
    weightPower: 1.35,
    rimStrength: 0.15,
  });
  applyWindAndRimShader(oakCanopyMat, windUniforms, {
    minY: -0.9,
    maxY: 2.2,
    swayScale: 0.22,
    weightPower: 1.35,
    rimStrength: 0.2,
  });
  applyWindAndRimShader(oakCanopyLightMat, windUniforms, {
    minY: -0.9,
    maxY: 2.2,
    swayScale: 0.25,
    weightPower: 1.35,
    rimStrength: 0.24,
  });
  const birchCanopyMat = new THREE.MeshToonMaterial({
    color: 0x6ea64d,
    gradientMap: textures.toonGradient,
  });
  const birchCanopyWarmMat = new THREE.MeshToonMaterial({
    color: 0x86b554,
    gradientMap: textures.toonGradient,
  });
  applyWindAndRimShader(birchCanopyMat, windUniforms, {
    minY: -0.8,
    maxY: 2.0,
    swayScale: 0.24,
    weightPower: 1.3,
    rimStrength: 0.22,
  });
  applyWindAndRimShader(birchCanopyWarmMat, windUniforms, {
    minY: -0.8,
    maxY: 2.0,
    swayScale: 0.26,
    weightPower: 1.3,
    rimStrength: 0.25,
  });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  disposables.push(
    oakBarkMat,
    birchBarkMat,
    oakCanopyDeepMat,
    oakCanopyMat,
    oakCanopyLightMat,
    birchCanopyMat,
    birchCanopyWarmMat,
    shadowMat
  );

  const trunkProfile = [
    new THREE.Vector2(0.56, 0),
    new THREE.Vector2(0.37, 0.65),
    new THREE.Vector2(0.28, 2.2),
    new THREE.Vector2(0.19, 4.3),
  ];
  const oakTrunkGeo = new THREE.LatheGeometry(trunkProfile, 14);
  const birchTrunkGeo = new THREE.CylinderGeometry(0.068, 0.145, 5.45, 14, 10);
  birchTrunkGeo.translate(0, 2.725, 0);
  // Subtle organic botanical curve along birch trunks so they never look like straight poles
  const bPos = birchTrunkGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const y = bPos.getY(i);
    const t = Math.max(0, y / 5.45);
    bPos.setX(i, bPos.getX(i) + Math.sin(t * Math.PI * 0.92) * 0.22);
    bPos.setZ(i, bPos.getZ(i) + Math.sin(t * Math.PI * 1.4) * 0.08);
  }
  birchTrunkGeo.computeVertexNormals();

  const branchGeo = new THREE.CylinderGeometry(0.072, 0.145, 2.0, 9);
  branchGeo.translate(0, 1.0, 0);
  const canopyGeoA = createLushCanopyPuffGeo(1.28, 1.1);
  const canopyGeoB = createLushCanopyPuffGeo(1.02, 2.9);
  const canopyGeoC = createLushCanopyPuffGeo(0.84, 4.7);
  const trunkShadowGeo = new THREE.CircleGeometry(1.75, 24);
  disposables.push(
    oakTrunkGeo,
    birchTrunkGeo,
    branchGeo,
    canopyGeoA,
    canopyGeoB,
    canopyGeoC,
    trunkShadowGeo
  );

  const heroTrees = [
    { kind: 'oak', x: -8.3, z: 0.7, s: 1.04, rot: 0.4 },
    { kind: 'birch', x: -6.15, z: -2.35, s: 0.9, rot: 1.2 },
    { kind: 'oak', x: -11.0, z: -4.2, s: 1.24, rot: 2.1 },
    { kind: 'birch', x: 6.25, z: -1.9, s: 0.92, rot: -0.7 },
    { kind: 'oak', x: 8.6, z: 0.85, s: 1.05, rot: -1.4 },
    { kind: 'oak', x: 11.4, z: -4.5, s: 1.22, rot: 0.8 },
    { kind: 'birch', x: -13.7, z: -0.7, s: 1.08, rot: 0.1 },
    { kind: 'birch', x: 13.9, z: -1.1, s: 1.04, rot: 1.8 },
  ];

  for (const spec of heroTrees) {
    const treeGroup = new THREE.Group();
    const gy = groundHeightAt(spec.x, spec.z);
    treeGroup.position.set(spec.x, gy - 0.04, spec.z);
    treeGroup.rotation.y = spec.rot;
    treeGroup.scale.setScalar(spec.s);

    const sh = new THREE.Mesh(trunkShadowGeo, shadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.045;
    treeGroup.add(sh);

    if (spec.kind === 'oak') {
      const trunk = new THREE.Mesh(oakTrunkGeo, oakBarkMat);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      treeGroup.add(trunk);

      const b1 = new THREE.Mesh(branchGeo, oakBarkMat);
      b1.position.set(-0.08, 3.0, 0);
      b1.rotation.z = 0.72;
      b1.castShadow = true;
      const b2 = new THREE.Mesh(branchGeo, oakBarkMat);
      b2.position.set(0.08, 3.3, 0.06);
      b2.rotation.z = -0.64;
      b2.rotation.x = 0.22;
      b2.castShadow = true;
      treeGroup.add(b1, b2);

      // 3-tone illustrated layered oak crown (shaded base -> mid canopy -> sunlit upper ridge)
      const puffs = [
        { g: canopyGeoA, mat: oakCanopyDeepMat, p: [0.0, 4.75, -0.05] as [number, number, number], s: 1.1 },
        { g: canopyGeoB, mat: oakCanopyDeepMat, p: [-1.25, 4.25, 0.16] as [number, number, number], s: 1.04 },
        { g: canopyGeoB, mat: oakCanopyMat, p: [1.18, 4.38, -0.18] as [number, number, number], s: 1.02 },
        { g: canopyGeoB, mat: oakCanopyLightMat, p: [-0.35, 5.48, 0.28] as [number, number, number], s: 0.98 },
        { g: canopyGeoC, mat: oakCanopyLightMat, p: [0.78, 5.25, 0.34] as [number, number, number], s: 1.02 },
        { g: canopyGeoC, mat: oakCanopyMat, p: [0.1, 4.18, 0.92] as [number, number, number], s: 1.04 },
        { g: canopyGeoC, mat: oakCanopyMat, p: [-0.95, 4.92, -0.42] as [number, number, number], s: 0.92 },
      ];
      for (const pf of puffs) {
        const m = new THREE.Mesh(pf.g, pf.mat);
        m.position.set(...pf.p);
        m.scale.setScalar(pf.s);
        m.castShadow = true;
        treeGroup.add(m);
      }
    } else {
      const trunk = new THREE.Mesh(birchTrunkGeo, birchBarkMat);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      treeGroup.add(trunk);

      const b1 = new THREE.Mesh(branchGeo, birchBarkMat);
      b1.scale.set(0.42, 0.54, 0.42);
      b1.position.set(0.14, 3.65, 0.04);
      b1.rotation.z = 0.48;
      const b2 = new THREE.Mesh(branchGeo, birchBarkMat);
      b2.scale.set(0.36, 0.46, 0.36);
      b2.position.set(0.11, 4.05, -0.02);
      b2.rotation.z = -0.42;
      const b3 = new THREE.Mesh(branchGeo, birchBarkMat);
      b3.scale.set(0.3, 0.36, 0.3);
      b3.position.set(0.12, 4.45, 0.02);
      b3.rotation.x = 0.38;
      treeGroup.add(b1, b2, b3);

      const puffs = [
        { g: canopyGeoB, mat: birchCanopyMat, p: [0.12, 5.28, 0.05] as [number, number, number], s: 1.0 },
        { g: canopyGeoC, mat: birchCanopyMat, p: [-0.62, 4.65, 0.2] as [number, number, number], s: 0.92 },
        { g: canopyGeoC, mat: birchCanopyWarmMat, p: [0.74, 4.82, -0.1] as [number, number, number], s: 0.9 },
        { g: canopyGeoC, mat: birchCanopyWarmMat, p: [0.18, 5.92, 0.12] as [number, number, number], s: 0.8 },
        { g: canopyGeoC, mat: birchCanopyMat, p: [-0.22, 4.32, -0.42] as [number, number, number], s: 0.82 },
      ];
      for (const pf of puffs) {
        const m = new THREE.Mesh(pf.g, pf.mat);
        m.position.set(...pf.p);
        m.scale.setScalar(pf.s);
        m.castShadow = true;
        treeGroup.add(m);
      }
    }

    group.add(treeGroup);
  }

  // 5. Instanced Scalloped Evergreen Conifer Groves (98 clustered trees preserving central vista)
  const pineCount = 98;
  const pineCrownGeo = createConiferCrownGeo();
  const pineTrunkGeo = new THREE.CylinderGeometry(0.12, 0.21, 1.85, 8);
  pineTrunkGeo.translate(0, 0.92, 0);
  const pineCrownMat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap: textures.toonGradient,
  });
  applyWindAndRimShader(pineCrownMat, windUniforms, {
    minY: 1.2,
    maxY: 6.1,
    swayScale: 0.21,
    weightPower: 1.75,
    rimStrength: 0.16,
  });
  const pineTrunkMat = new THREE.MeshStandardMaterial({
    map: textures.barkAlbedo,
    roughness: 0.96,
    envMapIntensity: 0.16,
    color: 0x9c8974,
  });

  const pineCrowns = new THREE.InstancedMesh(pineCrownGeo, pineCrownMat, pineCount);
  const pineTrunks = new THREE.InstancedMesh(pineTrunkGeo, pineTrunkMat, pineCount);
  pineCrowns.castShadow = true;
  pineCrowns.receiveShadow = true;
  pineTrunks.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const pineColors = [0x245240, 0x2e614a, 0x20473a, 0x396c52];
  for (let i = 0; i < pineCount; i++) {
    // Organic flanking groves + deep wooded horizon skirt while leaving a luminous center clearing
    const side = i % 2 === 0 ? -1 : 1;
    let px: number;
    let pz: number;
    if (i < 58) {
      px = side * (5.2 + Math.pow(rand(), 0.78) * 19.5);
      pz = -5.4 - rand() * 17.5;
    } else {
      px = (rand() - 0.5) * 56;
      pz = -18.5 - rand() * 11.5;
      if (Math.abs(px) < 3.4) px += px >= 0 ? 3.8 : -3.8;
    }
    const py = groundHeightAt(px, pz) - 0.08;
    const scale = 0.7 + rand() * 0.48;
    dummy.position.set(px, py, pz);
    dummy.rotation.set(
      (rand() - 0.5) * 0.05,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.06
    );
    dummy.scale.set(
      scale * (0.86 + rand() * 0.24),
      scale * (0.94 + rand() * 0.22),
      scale * (0.86 + rand() * 0.24)
    );
    dummy.updateMatrix();
    pineCrowns.setMatrixAt(i, dummy.matrix);
    pineTrunks.setMatrixAt(i, dummy.matrix);
    const depthShift = pz < -16 ? 0.05 : 0;
    tint
      .setHex(pineColors[i % pineColors.length])
      .offsetHSL((rand() - 0.5) * 0.02 + depthShift, -depthShift * 0.55, (rand() - 0.5) * 0.045);
    pineCrowns.setColorAt(i, tint);
  }
  pineCrowns.instanceMatrix.needsUpdate = true;
  pineTrunks.instanceMatrix.needsUpdate = true;
  if (pineCrowns.instanceColor) pineCrowns.instanceColor.needsUpdate = true;
  pineCrowns.computeBoundingSphere();
  pineTrunks.computeBoundingSphere();
  group.add(pineTrunks, pineCrowns);
  disposables.push(pineCrownGeo, pineTrunkGeo, pineCrownMat, pineTrunkMat);

  // 6. Curated Clustered Meadow Grass Tufts (restraint over clutter)
  const grassCount = 240;
  const grassGeo = createGrassTuftGeo();
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.14,
    side: THREE.DoubleSide,
  });
  applyWindAndRimShader(grassMat, windUniforms, {
    minY: 0.0,
    maxY: 0.28,
    swayScale: 0.1,
    weightPower: 1.75,
    rimStrength: 0.0,
    flutterFreq: 3.0,
  });
  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  const grassTints = [0xffffff, 0xe8f3d8, 0xd8ebd0, 0xf2f0d4];
  const grassClusterCenters = [
    [-6.2, 2.8], [-4.8, 1.5], [5.4, 2.7], [6.6, 1.4],
    [-8.0, -0.5], [8.2, -0.4], [-3.2, -1.8], [3.6, -2.1],
    [-10.4, 1.9], [10.6, 2.1], [-2.0, 6.2], [2.4, 6.3],
  ];
  for (let i = 0; i < grassCount; i++) {
    const c = grassClusterCenters[i % grassClusterCenters.length];
    const angle = rand() * Math.PI * 2;
    const rad = Math.pow(rand(), 0.7) * 2.4;
    const gx = c[0] + Math.cos(angle) * rad;
    const gz = c[1] + Math.sin(angle) * rad;
    const pathDist = Math.abs(gz - footpathZAt(gx));
    const adjustedZ = pathDist < 0.92 ? gz + (gz >= footpathZAt(gx) ? 0.98 : -0.98) : gz;
    const gy = groundHeightAt(gx, adjustedZ) - 0.015;
    dummy.position.set(gx, gy, adjustedZ);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.72 + rand() * 0.45);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(i, dummy.matrix);
    tint.setHex(grassTints[i % grassTints.length]);
    grassMesh.setColorAt(i, tint);
  }
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  grassMesh.computeBoundingSphere();
  group.add(grassMesh);
  disposables.push(grassGeo, grassMat);

  // 7. Instanced Arching Botanical Woodland Ferns (vertex colored, NO glowing rim)
  const fernCount = 40;
  const fernGeo = createFernRosetteGeo();
  const fernMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.18,
    side: THREE.DoubleSide,
  });
  applyWindAndRimShader(fernMat, windUniforms, {
    minY: 0.0,
    maxY: 0.36,
    swayScale: 0.1,
    weightPower: 1.5,
    rimStrength: 0.0,
    flutterFreq: 2.3,
  });
  const fernMesh = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
  const fernTints = [0xffffff, 0xd8eed8, 0xe8f0d0];
  for (let i = 0; i < fernCount; i++) {
    const flank = i % 2 === 0 ? -1 : 1;
    const fx = flank * (3.8 + rand() * 11.2);
    const fz = -3.2 + rand() * 9.8;
    const fy = groundHeightAt(fx, fz) - 0.02;
    dummy.position.set(fx, fy, fz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(0.78 + rand() * 0.46);
    dummy.updateMatrix();
    fernMesh.setMatrixAt(i, dummy.matrix);
    tint.setHex(fernTints[i % fernTints.length]);
    fernMesh.setColorAt(i, tint);
  }
  fernMesh.instanceMatrix.needsUpdate = true;
  if (fernMesh.instanceColor) fernMesh.instanceColor.needsUpdate = true;
  fernMesh.computeBoundingSphere();
  group.add(fernMesh);
  disposables.push(fernGeo, fernMat);

  // 8. Smooth River Boulders & Subtle Bioluminescent Mushroom Clusters (keeps sculptural boulder contrast)
  const stoneGeo = createSmoothBoulderGeo(0.62);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x45524b,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.18,
    bumpMap: textures.groundBump,
    bumpScale: 0.06,
  });
  const stemGeo = new THREE.CylinderGeometry(0.018, 0.028, 0.15, 8);
  stemGeo.translate(0, 0.075, 0);
  const capGeo = new THREE.SphereGeometry(0.082, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
  capGeo.translate(0, 0.135, 0);
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x5c7872,
    roughness: 0.85,
    envMapIntensity: 0.16,
  });
  const mushroomCapMat = new THREE.MeshStandardMaterial({
    color: 0xb89b78,
    emissive: 0x29dcc4,
    emissiveIntensity: 0.0,
    roughness: 0.65,
  });
  const mushroomHaloMat = new THREE.SpriteMaterial({
    map: textures.particleGlow,
    color: 0x4ef5da,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  disposables.push(stoneGeo, stoneMat, stemGeo, capGeo, stemMat, mushroomCapMat, mushroomHaloMat);

  const stoneSpecs = [
    { x: -5.4, z: 3.3, s: 1.08 },
    { x: -4.45, z: 2.85, s: 0.62 },
    { x: 5.5, z: 3.25, s: 1.15 },
    { x: 6.4, z: 2.35, s: 0.68 },
    { x: -7.1, z: -0.9, s: 1.2 },
    { x: 7.4, z: -1.1, s: 1.04 },
  ];

  for (const st of stoneSpecs) {
    const sy = groundHeightAt(st.x, st.z);
    const rock = new THREE.Mesh(stoneGeo, stoneMat);
    rock.position.set(st.x, sy + 0.07 * st.s, st.z);
    rock.scale.setScalar(st.s);
    rock.rotation.y = rand() * Math.PI * 2;
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);

    const clusterCenterZ = st.z + 0.82 * st.s;
    const cy = groundHeightAt(st.x, clusterCenterZ);
    const halo = new THREE.Sprite(mushroomHaloMat);
    halo.position.set(st.x, cy + 0.14, clusterCenterZ);
    halo.scale.set(0.56 * st.s, 0.56 * st.s, 1);
    group.add(halo);

    for (let m = 0; m < 3; m++) {
      const mx = st.x + (m - 1) * 0.18 + (rand() - 0.5) * 0.07;
      const mz = clusterCenterZ + (rand() - 0.5) * 0.07;
      const my = groundHeightAt(mx, mz);
      const mush = new THREE.Group();
      mush.position.set(mx, my - 0.01, mz);
      mush.scale.setScalar(0.8 + rand() * 0.45);
      mush.rotation.z = (rand() - 0.5) * 0.16;
      mush.add(new THREE.Mesh(stemGeo, stemMat), new THREE.Mesh(capGeo, mushroomCapMat));
      group.add(mush);
    }
  }

  // 9. Delicate Angled Volumetric Sunlight God-Rays filtering into the glade
  const godrayGroup = new THREE.Group();
  const rayGeo = new THREE.CylinderGeometry(0.45, 2.35, 16, 18, 1, true);
  const godrayMat = createVolumetricGodrayMaterial();
  const rayConfigs = [
    { x: -6.8, y: 4.5, z: -2.2, rotZ: -0.44, rotX: 0.12, s: 0.9 },
    { x: -2.6, y: 5.0, z: -7.5, rotZ: -0.42, rotX: 0.12, s: 1.0 },
    { x: 1.9, y: 4.8, z: -9.5, rotZ: -0.4, rotX: 0.14, s: 1.1 },
    { x: 5.8, y: 4.4, z: -3.8, rotZ: -0.44, rotX: 0.1, s: 0.95 },
  ];
  for (const rc of rayConfigs) {
    const shaft = new THREE.Mesh(rayGeo, godrayMat);
    shaft.position.set(rc.x, rc.y, rc.z);
    shaft.rotation.set(rc.rotX, 0, rc.rotZ);
    shaft.scale.set(rc.s, 1.0, rc.s);
    godrayGroup.add(shaft);
  }
  group.add(godrayGroup);
  disposables.push(rayGeo, godrayMat);

  return {
    group,
    skyMat,
    mistMat,
    godrayMat,
    godrayGroup,
    mushroomCapMat,
    mushroomHaloMat,
    mountainMats,
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}
