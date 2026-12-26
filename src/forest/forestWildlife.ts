import * as THREE from 'three';
import { clampFoxXForAspect, footpathZAt, groundHeightAt } from './forestDioramaConfig';
import { applyBirdFlapShader, type WoodlandTextures } from './forestShaders';

export type FoxBehavior = 'idle' | 'trotting' | 'celebrating' | 'sleeping';

export interface FoxRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  torso: THREE.Mesh;
  headPivot: THREE.Group;
  earLPivot: THREE.Group;
  earRPivot: THREE.Group;
  legs: {
    fl: THREE.Group;
    fr: THREE.Group;
    bl: THREE.Group;
    br: THREE.Group;
  };
  tailSegments: THREE.Group[];
  shadowMesh: THREE.Mesh;
  materials: {
    fur: THREE.MeshStandardMaterial;
    cream: THREE.MeshStandardMaterial;
    dark: THREE.MeshStandardMaterial;
  };
  state: {
    x: number;
    z: number;
    targetX: number;
    facingYaw: number;
    behavior: FoxBehavior;
    celebrateTimer: number;
    earTwitchTimer: number;
    headTilt: number;
    tailLagAngle: number;
    tailLagVel: number;
    stridePhase: number;
    headYaw: number;
    headPitch: number;
  };
  dispose: () => void;
}

export interface SongbirdActor {
  group: THREE.Group;
  wingUniforms: {
    uTime: { value: number };
    uFlapSpeed: { value: number };
    uFlapAmp: { value: number };
    uPhase: { value: number };
  };
  curve: THREE.CatmullRomCurve3;
  curveProgress: number;
  curveSpeed: number;
  mode: 'curve' | 'toPerch' | 'perched';
  perchTimer: number;
  perchFractionX: number;
  perchStartPos: THREE.Vector3;
  perchDestPos: THREE.Vector3;
  perchLerp: number;
  screenPos: THREE.Vector2;
  fleeCooldown: number;
  dispose: () => void;
}

export interface ButterflySwarm {
  mesh: THREE.InstancedMesh;
  update: (
    dt: number,
    elapsed: number,
    cursorWorldX: number,
    cursorWorldY: number,
    cursorSpeed: number,
    cursorActive: boolean,
    visible: boolean
  ) => void;
  dispose: () => void;
}

export interface ParticleSystems {
  group: THREE.Group;
  update: (
    dt: number,
    elapsed: number,
    gustStrength: number,
    leafIntensity: number,
    pollenIntensity: number,
    fireflyIntensity: number,
    animated: boolean
  ) => void;
  dispose: () => void;
}

// Reusable scratch math objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scaleVec = new THREE.Vector3();

/**
 * Builds the 12+ part articulated Fox Companion with bottom-center ground pivot.
 */
export function createFoxCompanion(textures: WoodlandTextures, initialX = -2.6): FoxRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const furMat = new THREE.MeshStandardMaterial({
    color: 0xd96126,
    roughness: 0.86,
    metalness: 0.0,
    envMapIntensity: 0.28,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xf4ead8,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.22,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x2a1f1a,
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.2,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x160f0b,
    roughness: 0.12,
    metalness: 0.08,
  });
  const eyeGlintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  disposables.push(furMat, creamMat, darkMat, eyeMat, eyeGlintMat);

  // Contact shadow disc beneath paws
  const shadowGeo = new THREE.CircleGeometry(0.66, 24);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);
  disposables.push(shadowGeo, shadowMat);

  // Sculpted torso using LatheGeometry
  const torsoPts = [
    new THREE.Vector2(0.01, -0.44),
    new THREE.Vector2(0.17, -0.34),
    new THREE.Vector2(0.22, -0.04),
    new THREE.Vector2(0.23, 0.22),
    new THREE.Vector2(0.19, 0.42),
    new THREE.Vector2(0.01, 0.48),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 16);
  torsoGeo.rotateX(Math.PI / 2);
  torsoGeo.scale(0.92, 0.9, 1.04);
  const torso = new THREE.Mesh(torsoGeo, furMat);
  torso.position.set(0, 0.44, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);
  disposables.push(torsoGeo);

  // Fluffy cream chest ruff & soft neck bridge seamlessly connecting torso & head
  const neckGeo = new THREE.CylinderGeometry(0.135, 0.175, 0.2, 14);
  const neck = new THREE.Mesh(neckGeo, furMat);
  neck.position.set(0, 0.52, 0.33);
  neck.rotation.x = 0.26;
  neck.castShadow = true;
  bodyGroup.add(neck);
  disposables.push(neckGeo);

  const ruffGeo = new THREE.SphereGeometry(0.205, 16, 12);
  ruffGeo.scale(0.9, 1.06, 0.84);
  const ruff = new THREE.Mesh(ruffGeo, creamMat);
  ruff.position.set(0, 0.46, 0.34);
  ruff.castShadow = true;
  bodyGroup.add(ruff);
  disposables.push(ruffGeo);

  // Head pivot for independent cursor lookAt tracking & head tilts
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.62, 0.42);
  bodyGroup.add(headPivot);

  const craniumGeo = new THREE.SphereGeometry(0.215, 16, 14);
  craniumGeo.scale(1.06, 0.92, 1.02);
  const cranium = new THREE.Mesh(craniumGeo, furMat);
  cranium.castShadow = true;
  headPivot.add(cranium);
  disposables.push(craniumGeo);

  // Soft rounded cheek fur puffs blended smoothly into lower jawline (zero stray cone dot)
  const cheekGeo = new THREE.SphereGeometry(0.125, 12, 10);
  cheekGeo.scale(1.18, 0.72, 0.88);
  const cheekL = new THREE.Mesh(cheekGeo, creamMat);
  cheekL.position.set(-0.088, -0.072, 0.045);
  cheekL.rotation.set(0.08, -0.25, 0.12);
  const cheekR = new THREE.Mesh(cheekGeo, creamMat);
  cheekR.position.set(0.088, -0.072, 0.045);
  cheekR.rotation.set(0.08, 0.25, -0.12);
  headPivot.add(cheekL, cheekR);
  disposables.push(cheekGeo);

  // Tapered muzzle + cream jaw + glossy dark nose
  const snoutGeo = new THREE.ConeGeometry(0.115, 0.28, 12);
  snoutGeo.rotateX(Math.PI / 2);
  const snout = new THREE.Mesh(snoutGeo, furMat);
  snout.position.set(0, -0.03, 0.23);
  snout.castShadow = true;
  headPivot.add(snout);

  const jawGeo = new THREE.ConeGeometry(0.085, 0.22, 10);
  jawGeo.rotateX(Math.PI / 2);
  const jaw = new THREE.Mesh(jawGeo, creamMat);
  jaw.position.set(0, -0.07, 0.2);
  headPivot.add(jaw);

  const noseGeo = new THREE.SphereGeometry(0.042, 10, 10);
  const nose = new THREE.Mesh(noseGeo, darkMat);
  nose.position.set(0, -0.02, 0.37);
  headPivot.add(nose);
  disposables.push(snoutGeo, jawGeo, noseGeo);

  // Glossy eyes with crisp catchlight sparkle
  const eyeGeo = new THREE.SphereGeometry(0.036, 12, 10);
  const glintGeo = new THREE.SphereGeometry(0.011, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.095, 0.04, 0.178);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.095, 0.04, 0.178);
  const glintL = new THREE.Mesh(glintGeo, eyeGlintMat);
  glintL.position.set(-0.086, 0.052, 0.208);
  const glintR = new THREE.Mesh(glintGeo, eyeGlintMat);
  glintR.position.set(0.102, 0.052, 0.208);
  headPivot.add(eyeL, eyeR, glintL, glintR);
  disposables.push(eyeGeo, glintGeo);

  // Expressive ears with cream inner linings & dark fur tips
  const earOuterGeo = new THREE.ConeGeometry(0.088, 0.23, 10);
  const earInnerGeo = new THREE.ConeGeometry(0.048, 0.15, 8);
  const earTipGeo = new THREE.ConeGeometry(0.042, 0.09, 8);
  const buildEar = (side: -1 | 1) => {
    const ep = new THREE.Group();
    ep.position.set(side * 0.125, 0.16, -0.02);
    ep.rotation.z = -side * 0.22;
    ep.rotation.x = 0.12;
    const outer = new THREE.Mesh(earOuterGeo, furMat);
    outer.position.y = 0.09;
    outer.castShadow = true;
    const inner = new THREE.Mesh(earInnerGeo, creamMat);
    inner.position.set(0, 0.08, 0.036);
    const tip = new THREE.Mesh(earTipGeo, darkMat);
    tip.position.set(0, 0.175, 0.0);
    ep.add(outer, inner, tip);
    headPivot.add(ep);
    return ep;
  };
  const earLPivot = buildEar(-1);
  const earRPivot = buildEar(1);
  disposables.push(earOuterGeo, earInnerGeo, earTipGeo);

  // 4 Articulated Legs with rounded shoulder/haunch caps & tapered dark socks
  const shoulderGeo = new THREE.SphereGeometry(0.09, 12, 10);
  shoulderGeo.scale(0.82, 1.15, 1.05);
  const upperLegGeo = new THREE.CylinderGeometry(0.068, 0.048, 0.24, 12);
  const kneeGeo = new THREE.SphereGeometry(0.048, 10, 8);
  const lowerLegGeo = new THREE.CylinderGeometry(0.046, 0.034, 0.22, 12);
  const pawGeo = new THREE.SphereGeometry(0.048, 10, 8);
  pawGeo.scale(1.0, 0.68, 1.32);

  const buildLeg = (lx: number, lz: number, isBack: boolean) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.39, lz);
    const shoulder = new THREE.Mesh(shoulderGeo, furMat);
    shoulder.position.set(0, -0.02, isBack ? -0.01 : 0.01);
    shoulder.scale.setScalar(isBack ? 1.12 : 0.96);
    const upper = new THREE.Mesh(upperLegGeo, furMat);
    upper.position.y = -0.11;
    upper.castShadow = true;
    const knee = new THREE.Mesh(kneeGeo, furMat);
    knee.position.y = -0.21;
    const lower = new THREE.Mesh(lowerLegGeo, darkMat);
    lower.position.y = -0.28;
    lower.castShadow = true;
    const paw = new THREE.Mesh(pawGeo, darkMat);
    paw.position.set(0, -0.37, 0.024);
    legPivot.add(shoulder, upper, knee, lower, paw);
    bodyGroup.add(legPivot);
    return legPivot;
  };

  const legs = {
    fl: buildLeg(-0.125, 0.25, false),
    fr: buildLeg(0.125, 0.25, false),
    bl: buildLeg(-0.135, -0.26, true),
    br: buildLeg(0.135, -0.26, true),
  };
  disposables.push(shoulderGeo, upperLegGeo, kneeGeo, lowerLegGeo, pawGeo);

  // Lush seamless plush multi-segment fox tail (generous overlapping taper + cream tip)
  const tailSeg0Geo = new THREE.CapsuleGeometry(0.088, 0.16, 10, 16);
  const tailSeg1Geo = new THREE.CapsuleGeometry(0.116, 0.2, 10, 16);
  const tailSeg2Geo = new THREE.CapsuleGeometry(0.128, 0.18, 10, 16);
  const tailTipGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.126, 0.0),
      new THREE.Vector2(0.122, 0.06),
      new THREE.Vector2(0.095, 0.14),
      new THREE.Vector2(0.045, 0.22),
      new THREE.Vector2(0.002, 0.26),
    ],
    16
  );
  disposables.push(tailSeg0Geo, tailSeg1Geo, tailSeg2Geo, tailTipGeo);

  const tailSeg0 = new THREE.Group();
  tailSeg0.position.set(0, 0.43, -0.35);
  tailSeg0.rotation.x = -1.16;
  const m0 = new THREE.Mesh(tailSeg0Geo, furMat);
  m0.position.y = 0.08;
  m0.castShadow = true;
  tailSeg0.add(m0);
  bodyGroup.add(tailSeg0);

  const tailSeg1 = new THREE.Group();
  tailSeg1.position.set(0, 0.13, 0);
  tailSeg1.rotation.x = -0.1;
  const m1 = new THREE.Mesh(tailSeg1Geo, furMat);
  m1.position.y = 0.095;
  m1.castShadow = true;
  tailSeg1.add(m1);
  tailSeg0.add(tailSeg1);

  const tailSeg2 = new THREE.Group();
  tailSeg2.position.set(0, 0.165, 0);
  tailSeg2.rotation.x = -0.06;
  const m2 = new THREE.Mesh(tailSeg2Geo, furMat);
  m2.position.y = 0.085;
  m2.castShadow = true;
  tailSeg2.add(m2);
  tailSeg1.add(tailSeg2);

  const tailTipGroup = new THREE.Group();
  tailTipGroup.position.set(0, 0.15, 0);
  const m3 = new THREE.Mesh(tailTipGeo, creamMat);
  m3.castShadow = true;
  tailTipGroup.add(m3);
  tailSeg2.add(tailTipGroup);

  const startX = initialX;
  const startZ = footpathZAt(startX);
  root.position.set(startX, groundHeightAt(startX, startZ), startZ);
  root.rotation.y = Math.PI * 0.42;

  return {
    root,
    bodyGroup,
    torso,
    headPivot,
    earLPivot,
    earRPivot,
    legs,
    tailSegments: [tailSeg0, tailSeg1, tailSeg2, tailTipGroup],
    shadowMesh,
    materials: { fur: furMat, cream: creamMat, dark: darkMat },
    state: {
      x: startX,
      z: startZ,
      targetX: startX,
      facingYaw: Math.PI * 0.42,
      behavior: 'idle',
      celebrateTimer: 0,
      earTwitchTimer: 2.0,
      headTilt: 0,
      tailLagAngle: 0,
      tailLagVel: 0,
      stridePhase: 0,
      headYaw: 0,
      headPitch: 0,
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

/**
 * Advances articulated fox kinematics, cursor head-tracking, tail spring physics, and behaviors.
 */
export function updateFoxCompanion(
  rig: FoxRig,
  dt: number,
  elapsed: number,
  cursorWorldX: number,
  cursorWorldY: number,
  isNight: boolean,
  calmMode: boolean,
  viewportAspect: number
): void {
  const st = rig.state;

  // Keep fox framed cleanly inside portrait & narrow viewports so neither nose nor tail clips offscreen
  if (viewportAspect < 0.65 && st.celebrateTimer <= 0) {
    st.targetX = -0.15;
  } else {
    st.targetX = clampFoxXForAspect(st.targetX, viewportAspect);
  }
  st.x = clampFoxXForAspect(st.x, viewportAspect);
  st.z = footpathZAt(st.x);

  // Determine behavior priority
  if (st.celebrateTimer > 0) {
    st.celebrateTimer = Math.max(0, st.celebrateTimer - dt);
    st.behavior = 'celebrating';
  } else if (isNight) {
    st.behavior = 'sleeping';
  } else {
    const dx = st.targetX - st.x;
    if (Math.abs(dx) > 0.14) {
      st.behavior = 'trotting';
    } else {
      st.behavior = 'idle';
    }
  }

  // Horizontal movement along mossy foreground footpath
  if (st.behavior === 'trotting') {
    const speed = calmMode ? 1.8 : 3.4;
    const dx = st.targetX - st.x;
    const step = Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
    st.x = clampFoxXForAspect(st.x + step, viewportAspect);
    st.z = footpathZAt(st.x);
    const desiredYaw = dx >= 0 ? Math.PI * 0.44 : -Math.PI * 0.44;
    st.facingYaw = THREE.MathUtils.damp(st.facingYaw, desiredYaw, 8.5, dt);
    st.stridePhase += dt * (calmMode ? 8.5 : 13.5);
  } else if (st.behavior === 'sleeping') {
    const sleepYaw = st.facingYaw >= 0 ? Math.PI * 0.34 : -Math.PI * 0.34;
    st.facingYaw = THREE.MathUtils.damp(st.facingYaw, sleepYaw, 5.0, dt);
  } else {
    const idleYaw = THREE.MathUtils.clamp((cursorWorldX - st.x) * 0.22, -0.75, 0.75) + (st.facingYaw >= 0 ? 0.65 : -0.65);
    st.facingYaw = THREE.MathUtils.damp(st.facingYaw, THREE.MathUtils.clamp(idleYaw, -Math.PI * 0.55, Math.PI * 0.55), 3.4, dt);
  }

  const groundY = groundHeightAt(st.x, st.z);
  rig.root.position.set(st.x, groundY, st.z);
  rig.root.rotation.y = st.facingYaw;

  // Behavior-specific posture & limb kinematics
  if (st.behavior === 'celebrating') {
    const hop = Math.abs(Math.sin(elapsed * 10.5)) * 0.42;
    rig.bodyGroup.position.y = hop;
    rig.bodyGroup.rotation.z = Math.sin(elapsed * 10.5) * 0.08;
    rig.torso.scale.set(1, 1 + Math.sin(elapsed * 21) * 0.04, 1);
    const legKick = Math.sin(elapsed * 14) * 0.55;
    rig.legs.fl.rotation.x = legKick;
    rig.legs.fr.rotation.x = -legKick;
    rig.legs.bl.rotation.x = -legKick * 0.8;
    rig.legs.br.rotation.x = legKick * 0.8;
    rig.legs.fl.scale.y = rig.legs.fr.scale.y = rig.legs.bl.scale.y = rig.legs.br.scale.y = 1;
    rig.shadowMesh.scale.setScalar(1 - hop * 0.42);
  } else if (st.behavior === 'trotting') {
    const bob = Math.abs(Math.sin(st.stridePhase)) * 0.055;
    rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, bob, 14, dt);
    rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, Math.sin(st.stridePhase) * 0.04, 10, dt);
    rig.torso.scale.set(1, 1 + Math.sin(st.stridePhase * 2) * 0.025, 1);

    const swing = Math.sin(st.stridePhase) * 0.52;
    rig.legs.fl.rotation.x = swing;
    rig.legs.br.rotation.x = swing;
    rig.legs.fr.rotation.x = -swing;
    rig.legs.bl.rotation.x = -swing;
    rig.legs.fl.scale.y = rig.legs.fr.scale.y = rig.legs.bl.scale.y = rig.legs.br.scale.y = 1;
    rig.shadowMesh.scale.setScalar(1 - bob * 0.8);
  } else if (st.behavior === 'sleeping') {
    // Cozy sleeping curl resting flush on the mossy trail
    rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, -0.27, 9, dt);
    rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, 0.06, 9, dt);
    const breath = 1 + Math.sin(elapsed * 1.3) * 0.032;
    rig.torso.scale.set(1.12, breath * 0.94, 0.94);

    // Tuck all 4 legs forward smoothly under flanks (no rigid horizontal splayed sticks!)
    rig.legs.fl.rotation.x = THREE.MathUtils.damp(rig.legs.fl.rotation.x, -1.26, 10, dt);
    rig.legs.fr.rotation.x = THREE.MathUtils.damp(rig.legs.fr.rotation.x, -1.26, 10, dt);
    rig.legs.bl.rotation.x = THREE.MathUtils.damp(rig.legs.bl.rotation.x, -1.14, 10, dt);
    rig.legs.br.rotation.x = THREE.MathUtils.damp(rig.legs.br.rotation.x, -1.14, 10, dt);
    const legFold = THREE.MathUtils.damp(rig.legs.fl.scale.y, 0.34, 10, dt);
    rig.legs.fl.scale.y = rig.legs.fr.scale.y = rig.legs.bl.scale.y = rig.legs.br.scale.y = legFold;
    rig.shadowMesh.scale.setScalar(1.36);
  } else {
    rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, 0, 8, dt);
    rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, 0, 8, dt);
    const breath = 1 + Math.sin(elapsed * 2.1) * 0.02;
    rig.torso.scale.set(1, breath, 1);
    rig.legs.fl.rotation.x = THREE.MathUtils.damp(rig.legs.fl.rotation.x, 0, 9, dt);
    rig.legs.fr.rotation.x = THREE.MathUtils.damp(rig.legs.fr.rotation.x, 0, 9, dt);
    rig.legs.bl.rotation.x = THREE.MathUtils.damp(rig.legs.bl.rotation.x, 0, 9, dt);
    rig.legs.br.rotation.x = THREE.MathUtils.damp(rig.legs.br.rotation.x, 0, 9, dt);
    rig.legs.fl.scale.y = rig.legs.fr.scale.y = rig.legs.bl.scale.y = rig.legs.br.scale.y = THREE.MathUtils.damp(rig.legs.fl.scale.y, 1, 9, dt);
    rig.shadowMesh.scale.setScalar(1.0);
  }

  // Independent cursor-tracking head LookAt + inquisitive head tilt
  if (st.behavior === 'sleeping') {
    st.headYaw = THREE.MathUtils.damp(st.headYaw, 0.42, 8.5, dt);
    st.headPitch = THREE.MathUtils.damp(st.headPitch, 0.34, 8.5, dt);
    st.headTilt = THREE.MathUtils.damp(st.headTilt, -0.2, 8.5, dt);
  } else {
    const relX = cursorWorldX - st.x;
    const relY = cursorWorldY - (groundY + 0.65);
    const cosY = Math.cos(-st.facingYaw);
    const sinY = Math.sin(-st.facingYaw);
    const localX = relX * cosY - (3.2 - st.z) * sinY;
    const localZ = relX * sinY + (3.2 - st.z) * cosY;
    const targetHeadYaw = THREE.MathUtils.clamp(Math.atan2(localX, Math.max(1.2, Math.abs(localZ))), -0.82, 0.82);
    const targetHeadPitch = THREE.MathUtils.clamp(-relY * 0.14, -0.35, 0.28);
    const targetTilt = st.behavior === 'idle' ? THREE.MathUtils.clamp(relX * 0.04, -0.18, 0.18) + Math.sin(elapsed * 0.7) * 0.05 : 0;

    st.headYaw = THREE.MathUtils.damp(st.headYaw, targetHeadYaw, 7.0, dt);
    st.headPitch = THREE.MathUtils.damp(st.headPitch, targetHeadPitch, 6.5, dt);
    st.headTilt = THREE.MathUtils.damp(st.headTilt, targetTilt, 4.5, dt);
  }
  rig.headPivot.rotation.set(st.headPitch, st.headYaw, st.headTilt);

  // Periodic ear twitches
  st.earTwitchTimer -= dt;
  if (st.earTwitchTimer <= 0) {
    st.earTwitchTimer = 2.2 + ((Math.sin(elapsed * 13.7) * 0.5 + 0.5) * 3.4);
  }
  const twitchWindow = st.earTwitchTimer < 0.24 ? Math.sin((st.earTwitchTimer / 0.24) * Math.PI * 2) * 0.28 : 0;
  rig.earLPivot.rotation.z = 0.22 + twitchWindow;
  rig.earRPivot.rotation.z = -0.22 - twitchWindow * 0.6;

  // Multi-segment physics-driven wagging tail (curls forward around flank when sleeping!)
  const wagFreq = st.behavior === 'celebrating' ? 14.0 : st.behavior === 'trotting' ? 7.2 : st.behavior === 'sleeping' ? 0.9 : 2.6;
  const wagAmp = st.behavior === 'celebrating' ? 0.45 : st.behavior === 'trotting' ? 0.18 : st.behavior === 'sleeping' ? 0.03 : 0.12;
  const targetTail =
    st.behavior === 'sleeping'
      ? 0.68
      : Math.sin(elapsed * wagFreq) * wagAmp;

  const springK = 54;
  const damping = 7.5;
  const accel = (targetTail - st.tailLagAngle) * springK - st.tailLagVel * damping;
  st.tailLagVel += accel * Math.min(dt, 0.04);
  st.tailLagAngle += st.tailLagVel * Math.min(dt, 0.04);

  if (st.behavior === 'sleeping') {
    // Curl plush tail warmly sideways forward along camera-facing flank into a cozy crescent
    rig.tailSegments[0].rotation.x = THREE.MathUtils.damp(rig.tailSegments[0].rotation.x, -1.52, 8, dt);
    rig.tailSegments[0].rotation.z = THREE.MathUtils.damp(rig.tailSegments[0].rotation.z, 0.82, 8, dt);
    rig.tailSegments[1].rotation.x = THREE.MathUtils.damp(rig.tailSegments[1].rotation.x, -0.04, 8, dt);
    rig.tailSegments[1].rotation.z = THREE.MathUtils.damp(rig.tailSegments[1].rotation.z, 0.78, 8, dt);
    rig.tailSegments[2].rotation.z = THREE.MathUtils.damp(rig.tailSegments[2].rotation.z, 0.68, 8, dt);
    rig.tailSegments[3].rotation.z = THREE.MathUtils.damp(rig.tailSegments[3].rotation.z, 0.56, 8, dt);
  } else {
    rig.tailSegments[0].rotation.x = THREE.MathUtils.damp(
      rig.tailSegments[0].rotation.x,
      -1.16 + Math.sin(elapsed * 2.2) * 0.04,
      8,
      dt
    );
    rig.tailSegments[1].rotation.x = THREE.MathUtils.damp(rig.tailSegments[1].rotation.x, -0.1, 8, dt);
    rig.tailSegments[0].rotation.z = st.tailLagAngle * 0.55;
    rig.tailSegments[1].rotation.z = st.tailLagAngle * 0.75;
    rig.tailSegments[2].rotation.z = st.tailLagAngle * 0.9;
    rig.tailSegments[3].rotation.z = st.tailLagAngle * 1.05;
  }
}

/**
 * Builds sculpted stylized songbirds with vertex-shader wing flapping and CatmullRomCurve3 flight paths.
 */
export function createSongbirdFlock(textures: WoodlandTextures): SongbirdActor[] {
  const specs = [
    {
      breast: 0xe27246,
      back: 0x6c5448,
      perchFractionX: 0.24,
      speed: 0.068,
      phase: 0.0,
      points: [
        new THREE.Vector3(-12, 5.2, -3.5),
        new THREE.Vector3(-5.2, 6.4, -1.2),
        new THREE.Vector3(2.4, 5.6, -4.5),
        new THREE.Vector3(11.5, 6.3, -2.0),
        new THREE.Vector3(6.8, 4.4, -7.2),
        new THREE.Vector3(-4.8, 4.8, -6.5),
      ],
    },
    {
      breast: 0xd99b38,
      back: 0x456352,
      perchFractionX: 0.78,
      speed: 0.056,
      phase: 2.1,
      points: [
        new THREE.Vector3(11.2, 4.8, -5.0),
        new THREE.Vector3(4.5, 6.8, -2.2),
        new THREE.Vector3(-3.8, 5.9, -6.0),
        new THREE.Vector3(-11.8, 6.5, -2.4),
        new THREE.Vector3(-6.2, 4.3, -8.0),
        new THREE.Vector3(5.2, 4.6, -7.5),
      ],
    },
    {
      breast: 0x8fb8d6,
      back: 0x3b5870,
      perchFractionX: 0.52,
      speed: 0.062,
      phase: 4.2,
      points: [
        new THREE.Vector3(-9.0, 6.6, -7.5),
        new THREE.Vector3(0.0, 7.2, -4.8),
        new THREE.Vector3(9.6, 6.1, -6.8),
        new THREE.Vector3(4.0, 5.1, -9.5),
        new THREE.Vector3(-5.8, 5.5, -9.2),
      ],
    },
  ];

  return specs.map((spec, idx) => {
    const disposables: Array<{ dispose: () => void }> = [];
    const group = new THREE.Group();

    const backMat = new THREE.MeshToonMaterial({
      color: spec.back,
      gradientMap: textures.toonGradient,
    });
    const breastMat = new THREE.MeshToonMaterial({
      color: spec.breast,
      gradientMap: textures.toonGradient,
    });
    const beakMat = new THREE.MeshToonMaterial({
      color: 0xf4b644,
      gradientMap: textures.toonGradient,
    });
    disposables.push(backMat, breastMat, beakMat);

    // Sculpted teardrop body
    const bodyGeo = new THREE.SphereGeometry(0.14, 12, 10);
    bodyGeo.scale(0.86, 0.9, 1.38);
    const bodyMesh = new THREE.Mesh(bodyGeo, backMat);
    group.add(bodyMesh);

    const breastGeo = new THREE.SphereGeometry(0.125, 10, 10);
    breastGeo.scale(0.82, 0.85, 1.12);
    const breastMesh = new THREE.Mesh(breastGeo, breastMat);
    breastMesh.position.set(0, -0.025, 0.03);
    group.add(breastMesh);

    const headGeo = new THREE.SphereGeometry(0.095, 10, 10);
    const headMesh = new THREE.Mesh(headGeo, backMat);
    headMesh.position.set(0, 0.09, 0.14);
    group.add(headMesh);

    const beakGeo = new THREE.ConeGeometry(0.028, 0.09, 5);
    beakGeo.rotateX(Math.PI / 2);
    const beakMesh = new THREE.Mesh(beakGeo, beakMat);
    beakMesh.position.set(0, 0.085, 0.25);
    group.add(beakMesh);

    const tailGeo = new THREE.ConeGeometry(0.06, 0.2, 4);
    tailGeo.rotateX(-Math.PI / 2);
    tailGeo.scale(1.1, 0.24, 1.0);
    const tailMesh = new THREE.Mesh(tailGeo, backMat);
    tailMesh.position.set(0, 0.02, -0.22);
    tailMesh.rotation.x = 0.22;
    group.add(tailMesh);

    // Custom symmetric avian wings (subdivided along X span so vertex flap shader bends gracefully)
    const wingGeo = new THREE.PlaneGeometry(0.88, 0.22, 14, 2);
    wingGeo.rotateX(-Math.PI / 2);
    // Taper wing tips cleanly
    const posAttr = wingGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const spanFrac = Math.abs(x) / 0.44;
      const chordScale = 1.0 - spanFrac * 0.62;
      posAttr.setZ(i, z * chordScale - spanFrac * 0.08);
    }
    wingGeo.computeVertexNormals();

    const wingUniforms = {
      uTime: { value: 0 },
      uFlapSpeed: { value: 14.0 },
      uFlapAmp: { value: 0.24 },
      uPhase: { value: spec.phase },
    };
    const wingMat = new THREE.MeshToonMaterial({
      color: spec.back,
      gradientMap: textures.toonGradient,
      side: THREE.DoubleSide,
    });
    applyBirdFlapShader(wingMat, wingUniforms);
    const wingsMesh = new THREE.Mesh(wingGeo, wingMat);
    wingsMesh.position.set(0, 0.05, 0.01);
    group.add(wingsMesh);
    disposables.push(bodyGeo, breastGeo, headGeo, beakGeo, tailGeo, wingGeo, wingMat);

    group.scale.setScalar(1.28);

    const curve = new THREE.CatmullRomCurve3(spec.points, true, 'catmullrom', 0.5);
    return {
      group,
      wingUniforms,
      curve,
      curveProgress: idx * 0.31,
      curveSpeed: spec.speed,
      mode: 'curve',
      perchTimer: 2.5 + idx * 1.8,
      perchFractionX: spec.perchFractionX,
      perchStartPos: new THREE.Vector3(),
      perchDestPos: new THREE.Vector3(),
      perchLerp: 0,
      screenPos: new THREE.Vector2(-999, -999),
      fleeCooldown: 0,
      dispose: () => disposables.forEach((d) => d.dispose()),
    };
  });
}

/**
 * Updates CatmullRomCurve3 songbird flight, card-top perching, and 120px cursor startle flee.
 */
export function updateSongbirdFlock(
  birds: SongbirdActor[],
  dt: number,
  elapsed: number,
  camera: THREE.PerspectiveCamera,
  viewportW: number,
  viewportH: number,
  pointerClientX: number,
  pointerClientY: number,
  perchRect: { left: number; top: number; width: number; height: number } | null,
  isNight: boolean,
  calmMode: boolean
): void {
  for (let i = 0; i < birds.length; i++) {
    const b = birds[i];
    b.group.visible = !isNight;
    if (isNight) continue;

    b.wingUniforms.uTime.value = elapsed;
    b.fleeCooldown = Math.max(0, b.fleeCooldown - dt);

    // Project bird's world pos to screen coordinates to check 120px cursor proximity
    b.group.updateMatrixWorld();
    _v1.copy(b.group.position).project(camera);
    b.screenPos.set((_v1.x * 0.5 + 0.5) * viewportW, (-_v1.y * 0.5 + 0.5) * viewportH);

    const canPerch =
      !calmMode &&
      perchRect !== null &&
      perchRect.width > 200 &&
      perchRect.top > 56 &&
      i < 2;

    if (b.mode === 'curve') {
      b.curveProgress = (b.curveProgress + b.curveSpeed * (calmMode ? 0.6 : 1) * dt) % 1;
      b.curve.getPointAt(b.curveProgress, _v1);
      b.curve.getTangentAt(b.curveProgress, _v2);
      b.group.position.copy(_v1);
      _v3.copy(_v1).add(_v2);
      b.group.lookAt(_v3);

      // Glide burst vs steady flap
      const glideWave = Math.sin(elapsed * 1.3 + i * 2.0);
      b.wingUniforms.uFlapSpeed.value = glideWave > 0.3 ? 3.2 : 14.5;
      b.wingUniforms.uFlapAmp.value = glideWave > 0.3 ? 0.06 : 0.25;

      b.perchTimer -= dt;
      if (canPerch && b.perchTimer <= 0 && b.fleeCooldown <= 0 && perchRect) {
        // Unproject top edge of calendar card into 3D world space at z = 2.6
        const targetScreenX =
          perchRect.left +
          Math.max(44, Math.min(perchRect.width - 44, perchRect.width * b.perchFractionX));
        const targetScreenY = perchRect.top - 6;
        const ndcX = (targetScreenX / Math.max(1, viewportW)) * 2 - 1;
        const ndcY = -((targetScreenY / Math.max(1, viewportH)) * 2 - 1);
        _v2.set(ndcX, ndcY, 0.5).unproject(camera);
        _v2.sub(camera.position).normalize();
        const targetZ = 2.8;
        const tRay = (targetZ - camera.position.z) / _v2.z;
        b.perchDestPos.copy(camera.position).addScaledVector(_v2, tRay);
        b.perchStartPos.copy(b.group.position);
        b.perchLerp = 0;
        b.mode = 'toPerch';
      }
    } else if (b.mode === 'toPerch') {
      b.perchLerp = Math.min(1, b.perchLerp + dt * 0.72);
      const ease = b.perchLerp * b.perchLerp * (3 - 2 * b.perchLerp);
      _v1.lerpVectors(b.perchStartPos, b.perchDestPos, ease);
      _v1.y += Math.sin(ease * Math.PI) * 0.95;
      _v2.subVectors(_v1, b.group.position);
      if (_v2.lengthSq() > 0.0001) {
        _v3.copy(_v1).add(_v2);
        b.group.lookAt(_v3);
      }
      b.group.position.copy(_v1);
      b.wingUniforms.uFlapSpeed.value = 17.0;
      b.wingUniforms.uFlapAmp.value = 0.24;

      if (b.perchLerp >= 1) {
        b.mode = 'perched';
        b.perchTimer = 5.0 + i * 2.0;
        b.group.rotation.set(0, i === 0 ? 0.5 : -0.5, 0);
      }
    } else {
      // Perched cleanly on top edge of calendar container
      if (perchRect) {
        const targetScreenX =
          perchRect.left +
          Math.max(44, Math.min(perchRect.width - 44, perchRect.width * b.perchFractionX));
        const targetScreenY = perchRect.top - 6;
        const ndcX = (targetScreenX / Math.max(1, viewportW)) * 2 - 1;
        const ndcY = -((targetScreenY / Math.max(1, viewportH)) * 2 - 1);
        _v2.set(ndcX, ndcY, 0.5).unproject(camera);
        _v2.sub(camera.position).normalize();
        const tRay = (2.8 - camera.position.z) / _v2.z;
        b.group.position.copy(camera.position).addScaledVector(_v2, tRay);
      }
      // Subtle perched idle hop & head turn
      b.group.position.y += Math.abs(Math.sin(elapsed * 2.4 + i)) * 0.025;
      b.group.rotation.y = (i === 0 ? 0.45 : -0.45) + Math.sin(elapsed * 1.4 + i) * 0.28;
      b.wingUniforms.uFlapSpeed.value = 2.0;
      b.wingUniforms.uFlapAmp.value = 0.025;

      b.perchTimer -= dt;
      const distPx = Math.hypot(pointerClientX - b.screenPos.x, pointerClientY - b.screenPos.y);
      if (distPx < 120 || b.perchTimer <= 0 || !canPerch) {
        b.mode = 'curve';
        b.fleeCooldown = 4.5;
        b.perchTimer = 5.0 + Math.random() * 5.0;
        b.wingUniforms.uFlapSpeed.value = 22.0;
        b.wingUniforms.uFlapAmp.value = 0.3;
      }
    }
  }
}

/**
 * Instanced iridescent butterfly swarm orbiting clearings & slow cursor movements.
 */
export function createButterflySwarm(count = 24): ButterflySwarm {
  // V-wing double triangle geometry
  const geo = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    // Left wing
    0, 0, 0.08,
    -0.14, 0.04, 0.12,
    -0.12, 0.03, -0.1,
    0, 0, -0.07,
    // Right wing
    0, 0, 0.08,
    0.12, 0.03, -0.1,
    0.14, 0.04, 0.12,
    0, 0, -0.07,
  ]);
  const indices = new Uint16Array([
    0, 1, 2, 0, 2, 3,
    4, 5, 6, 4, 6, 7,
  ]);
  const wingSide = new Float32Array([-1, -1, -1, -1, 1, 1, 1, 1]);
  const spanAttr = new Float32Array([0, 1, 0.9, 0, 0, 0.9, 1, 0]);
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.setAttribute('aSpan', new THREE.BufferAttribute(spanAttr, 1));
  geo.setAttribute('aSide', new THREE.BufferAttribute(wingSide, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();

  const uTime = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: false,
    uniforms: {
      uTime,
    },
    vertexShader: /* glsl */ `
      attribute float aSpan;
      attribute float aSide;
      uniform float uTime;
      varying vec3 vColor;
      varying float vSpan;
      varying float vFlap;

      void main() {
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.95, 0.78, 0.42);
        #endif
        float phase = float(gl_InstanceID) * 1.37;
        float flap = sin(uTime * 11.5 + phase);
        vFlap = flap;
        vSpan = aSpan;

        vec3 pos = position;
        pos.y += flap * aSpan * 0.095;
        pos.x *= (1.0 - abs(flap) * 0.25 * aSpan);

        vec4 worldPos = instanceMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vSpan;
      varying float vFlap;
      void main() {
        vec3 iridescence = mix(vColor, vec3(0.62, 0.92, 1.0), abs(vFlap) * vSpan * 0.52);
        gl_FragColor = vec4(iridescence, 1.0);
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const states = Array.from({ length: count }, (_, i) => {
    const flank = i % 2 === 0 ? -1 : 1;
    const bx = flank * (3.2 + ((i * 1.7) % 6.8));
    const by = 0.2 + ((i * 0.91) % 3.2);
    const bz = 2.0 - ((i * 1.3) % 7.5);
    return {
      baseX: bx,
      baseY: by,
      baseZ: bz,
      x: bx,
      y: by,
      z: bz,
      phase: i * 1.43,
      speed: 0.75 + (i % 4) * 0.2,
      scale: 0.75 + (i % 3) * 0.22,
    };
  });

  const colors = [0xf7c96b, 0x89d6f2, 0xf2a7c8, 0xc3e88d];
  const tmpColor = new THREE.Color();
  for (let i = 0; i < count; i++) {
    tmpColor.setHex(colors[i % colors.length]);
    mesh.setColorAt(i, tmpColor);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  return {
    mesh,
    update: (dt, elapsed, cursorWorldX, cursorWorldY, cursorSpeed, cursorActive, visible) => {
      mesh.visible = visible;
      if (!visible) return;
      uTime.value = elapsed;

      for (let i = 0; i < count; i++) {
        const s = states[i];
        const follow = cursorActive && cursorSpeed < 22 && i < 6;
        const gx = follow
          ? cursorWorldX + Math.sin(elapsed * 1.6 + s.phase) * 1.4
          : s.baseX + Math.sin(elapsed * s.speed + s.phase) * 1.35;
        const gy = follow
          ? Math.max(-0.2, cursorWorldY + Math.cos(elapsed * 1.9 + s.phase) * 0.75)
          : s.baseY + Math.sin(elapsed * (s.speed * 1.4) + s.phase) * 0.55;
        const gz = follow ? 3.5 + Math.cos(s.phase) * 0.8 : s.baseZ + Math.cos(elapsed * s.speed + s.phase) * 0.9;

        const prevX = s.x;
        const prevZ = s.z;
        s.x = THREE.MathUtils.damp(s.x, gx, 2.2, dt);
        s.y = THREE.MathUtils.damp(s.y, gy, 2.6, dt);
        s.z = THREE.MathUtils.damp(s.z, gz, 2.2, dt);

        const yaw = Math.atan2(s.x - prevX, s.z - prevZ || 0.001);
        _euler.set(0.18, yaw, Math.sin(elapsed * 4.0 + s.phase) * 0.14);
        _quat.setFromEuler(_euler);
        _v1.set(s.x, s.y, s.z);
        _scaleVec.setScalar(s.scale);
        _mat4.compose(_v1, _quat, _scaleVec);
        mesh.setMatrixAt(i, _mat4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Wind-driven drifting forest leaves, sunlit pollen motes, and glowing night fireflies.
 */
export function createForestParticles(textures: WoodlandTextures): ParticleSystems {
  const group = new THREE.Group();

  // 1. Drifting autumn/woodland leaves (THREE.Points)
  const leafCount = 95;
  const leafPositions = new Float32Array(leafCount * 3);
  const leafColors = new Float32Array(leafCount * 3);
  const leafPalette = [new THREE.Color(0xebae54), new THREE.Color(0xd2703c), new THREE.Color(0xa6c465)];
  const leafMeta = Array.from({ length: leafCount }, (_, i) => {
    const x = (Math.random() - 0.5) * 28;
    const y = Math.random() * 10 - 0.5;
    const z = -10 + Math.random() * 16;
    leafPositions[i * 3] = x;
    leafPositions[i * 3 + 1] = y;
    leafPositions[i * 3 + 2] = z;
    const c = leafPalette[i % leafPalette.length];
    leafColors[i * 3] = c.r;
    leafColors[i * 3 + 1] = c.g;
    leafColors[i * 3 + 2] = c.b;
    return {
      fallSpeed: 0.42 + Math.random() * 0.48,
      driftPhase: Math.random() * Math.PI * 2,
    };
  });
  const leafGeo = new THREE.BufferGeometry();
  leafGeo.setAttribute('position', new THREE.BufferAttribute(leafPositions, 3));
  leafGeo.setAttribute('color', new THREE.BufferAttribute(leafColors, 3));
  const leafMat = new THREE.PointsMaterial({
    size: 0.28,
    map: textures.leafSprite,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    opacity: 0.85,
  });
  const leafPoints = new THREE.Points(leafGeo, leafMat);
  group.add(leafPoints);

  // 2. Sunlit pollen motes
  const pollenCount = 140;
  const pollenPos = new Float32Array(pollenCount * 3);
  const pollenMeta = Array.from({ length: pollenCount }, (_, i) => {
    const x = (Math.random() - 0.5) * 26;
    const y = Math.random() * 8 - 0.4;
    const z = -8 + Math.random() * 14;
    pollenPos[i * 3] = x;
    pollenPos[i * 3 + 1] = y;
    pollenPos[i * 3 + 2] = z;
    return { bx: x, by: y, bz: z, phase: i * 0.61 };
  });
  const pollenGeo = new THREE.BufferGeometry();
  pollenGeo.setAttribute('position', new THREE.BufferAttribute(pollenPos, 3));
  const pollenMat = new THREE.PointsMaterial({
    size: 0.14,
    map: textures.particleGlow,
    color: 0xfff3be,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.65,
  });
  const pollenPoints = new THREE.Points(pollenGeo, pollenMat);
  group.add(pollenPoints);

  // 3. Bioluminescent night fireflies (luminous pulsing motes)
  const fireflyCount = 96;
  const fireflyPos = new Float32Array(fireflyCount * 3);
  const fireflyMeta = Array.from({ length: fireflyCount }, (_, i) => {
    const x = (Math.random() - 0.5) * 22;
    const y = -0.3 + Math.random() * 5.2;
    const z = -4.5 + Math.random() * 11.5;
    fireflyPos[i * 3] = x;
    fireflyPos[i * 3 + 1] = y;
    fireflyPos[i * 3 + 2] = z;
    return { bx: x, by: y, bz: z, phase: Math.random() * Math.PI * 2, speed: 0.55 + Math.random() * 0.65 };
  });
  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
  const fireflyMat = new THREE.PointsMaterial({
    size: 0.48,
    map: textures.particleGlow,
    color: 0xe6ff7a,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0,
  });
  const fireflyPoints = new THREE.Points(fireflyGeo, fireflyMat);
  group.add(fireflyPoints);

  return {
    group,
    update: (dt, elapsed, gustStrength, leafIntensity, pollenIntensity, fireflyIntensity, animated) => {
      group.visible = animated;
      if (!animated) return;

      leafMat.opacity = leafIntensity * 0.85;
      pollenMat.opacity = pollenIntensity * 0.58;
      fireflyMat.opacity = fireflyIntensity * (0.68 + 0.32 * Math.sin(elapsed * 2.4));

      leafPoints.visible = leafIntensity > 0.04;
      pollenPoints.visible = pollenIntensity > 0.04;
      fireflyPoints.visible = fireflyIntensity > 0.04;

      if (leafPoints.visible) {
        const attr = leafGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < leafCount; i++) {
          const m = leafMeta[i];
          let x = attr.getX(i) + (0.65 * gustStrength + Math.sin(elapsed * 1.3 + m.driftPhase) * 0.45) * dt;
          let y = attr.getY(i) - m.fallSpeed * dt;
          const z = attr.getZ(i) + Math.cos(elapsed * 0.9 + m.driftPhase) * 0.2 * dt;
          if (y < -1.1) {
            y = 8.6;
            x = (Math.random() - 0.5) * 26;
          }
          if (x > 14.5) x = -14.5;
          attr.setXYZ(i, x, y, z);
        }
        attr.needsUpdate = true;
      }

      if (pollenPoints.visible) {
        const attr = pollenGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pollenCount; i++) {
          const m = pollenMeta[i];
          attr.setXYZ(
            i,
            m.bx + Math.sin(elapsed * 0.6 + m.phase) * 0.7 + gustStrength * 0.4,
            m.by + Math.cos(elapsed * 0.45 + m.phase) * 0.45,
            m.bz + Math.sin(elapsed * 0.5 + m.phase) * 0.4
          );
        }
        attr.needsUpdate = true;
      }

      if (fireflyPoints.visible) {
        const attr = fireflyGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < fireflyCount; i++) {
          const m = fireflyMeta[i];
          attr.setXYZ(
            i,
            m.bx + Math.sin(elapsed * m.speed + m.phase) * 0.95,
            m.by + Math.cos(elapsed * m.speed * 1.2 + m.phase) * 0.55,
            m.bz + Math.sin(elapsed * m.speed * 0.8 + m.phase) * 0.65
          );
        }
        attr.needsUpdate = true;
      }
    },
    dispose: () => {
      leafGeo.dispose();
      leafMat.dispose();
      pollenGeo.dispose();
      pollenMat.dispose();
      fireflyGeo.dispose();
      fireflyMat.dispose();
    },
  };
}
