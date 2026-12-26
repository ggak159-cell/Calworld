import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import type { ForestMode } from '../../types/calendar';
import {
  clampFoxXForAspect,
  computeClampedParallax,
  computeWindGust,
  FOREST_CAMERA_BASE_LOOK,
  getForestCameraFov,
  getForestCameraPosition,
  interpolateMoodPalette,
} from '../../forest/forestDioramaConfig';
import {
  createWoodlandTextures,
  type GroundDappleUniforms,
  type WindUniforms,
} from '../../forest/forestShaders';
import { createForestEnvironment } from '../../forest/forestEnvironment';
import {
  createButterflySwarm,
  createForestParticles,
  createFoxCompanion,
  createSongbirdFlock,
  updateFoxCompanion,
  updateSongbirdFlock,
} from '../../forest/forestWildlife';

export interface PerchRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface ThreeForestStageProps {
  mode: ForestMode;
  hour: number;
  perchRect?: PerchRect | null;
  celebrationTrigger?: number;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const _tmpVec = new THREE.Vector3();
const _tmpSun = new THREE.Color();
const _tmpHemiSky = new THREE.Color();
const _tmpHemiGround = new THREE.Color();
const _tmpFog = new THREE.Color();

export function ThreeForestStage({
  mode,
  hour,
  perchRect,
  celebrationTrigger = 0,
}: ThreeForestStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<ForestMode>(mode);
  const hourRef = useRef<number>(hour);
  const perchRectRef = useRef<PerchRect | null>(perchRect || null);
  const syncMoodRef = useRef<(() => void) | null>(null);
  const triggerCelebrateRef = useRef<(() => void) | null>(null);

  modeRef.current = mode;
  hourRef.current = hour;
  perchRectRef.current = perchRect || null;

  useEffect(() => {
    syncMoodRef.current?.();
  }, [mode, hour]);

  useEffect(() => {
    if (celebrationTrigger > 0) {
      triggerCelebrateRef.current?.();
    }
  }, [celebrationTrigger]);

  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;

    const isSoftwareGl = detectSoftwareWebGL();
    document.documentElement.dataset.softwareGl = isSoftwareGl ? 'true' : 'false';

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReduced = reducedMotionQuery.matches;

    let destroyed = false;
    let rafId = 0;
    let timeoutId = 0;

    let width = Math.max(320, host.clientWidth || window.innerWidth);
    let height = Math.max(320, host.clientHeight || window.innerHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch (err) {
      console.warn('WebGLRenderer unavailable, skipping Three.js forest stage.', err);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    // Scene, Camera (FOV 38 Diorama), and Atmospheric Exponential Fog
    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2(0xbee0ce, 0.0135);
    scene.fog = fog;

    const initialAspect = width / height;
    const camera = new THREE.PerspectiveCamera(
      getForestCameraFov(initialAspect),
      initialAspect,
      0.5,
      195
    );
    camera.position.set(...getForestCameraPosition(initialAspect));
    camera.lookAt(...FOREST_CAMERA_BASE_LOOK);

    // Studio RoomEnvironment reflection map on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Warm/cool directional sun + hemisphere sky/ground lighting rig
    const sunLight = new THREE.DirectionalLight(0xfff4d6, 2.5);
    sunLight.position.set(12, 22, -16);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 64;
      const d = 18;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.02;
    }
    scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight(0x9ed4f0, 0x2e5936, 1.1);
    hemiLight.position.set(0, 30, 0);
    scene.add(hemiLight);

    // Subtle cool rim/fill light from behind the clearing
    const fillLight = new THREE.DirectionalLight(0x9cd8e8, 0.55);
    fillLight.position.set(-14, 10, -24);
    scene.add(fillLight);

    // Shared GLSL Shader Uniforms
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createWoodlandTextures(maxAniso);

    const windUniforms: WindUniforms = {
      uTime: { value: 0 },
      uGustStrength: { value: 0.65 },
      uRimColor: { value: new THREE.Color('#E9F8CF') },
      uRimStrength: { value: 1.0 },
    };

    const dappleUniforms: GroundDappleUniforms = {
      uTime: { value: 0 },
      uDappleColor: { value: new THREE.Color('#FFF6CE') },
      uDappleIntensity: { value: 0.65 },
    };

    const environment = createForestEnvironment(textures, windUniforms, dappleUniforms);
    scene.add(environment.group);

    // Articulated Living Wildlife (aspect-clamped initial spawn so fox never clips on portrait screens)
    const fox = createFoxCompanion(textures, clampFoxXForAspect(-2.4, initialAspect));
    scene.add(fox.root);

    const birds = createSongbirdFlock(textures);
    birds.forEach((b) => scene.add(b.group));

    const butterflies = createButterflySwarm(22);
    scene.add(butterflies.mesh);

    const particles = createForestParticles(textures);
    scene.add(particles.group);

    // Pre-compile shaders on hardware WebGL
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // GSAP-modulated parallax & wind gusts
    const parallaxState = {
      camOffsetX: 0,
      camOffsetY: 0,
      lookOffsetX: 0,
      lookOffsetY: 0,
    };
    const gustMod = { boost: 0 };
    const pointer = {
      clientX: width * 0.5,
      clientY: height * 0.5,
      lastX: width * 0.5,
      lastY: height * 0.5,
      worldX: 0,
      worldY: 1.2,
      speed: 0,
      active: false,
    };

    const updatePointerWorld = (cx: number, cy: number) => {
      const ndcX = (cx / Math.max(1, width)) * 2 - 1;
      const ndcY = -((cy / Math.max(1, height)) * 2 - 1);
      _tmpVec.set(ndcX, ndcY, 0.5).unproject(camera);
      _tmpVec.sub(camera.position).normalize();
      const t = (4.85 - camera.position.z) / (_tmpVec.z || -1);
      pointer.worldX = THREE.MathUtils.clamp(camera.position.x + _tmpVec.x * t, -6.4, 6.4);
      pointer.worldY = THREE.MathUtils.clamp(camera.position.y + _tmpVec.y * t, -1.0, 5.0);
    };

    const handlePointerMove = (e: PointerEvent) => {
      pointer.speed = Math.hypot(e.clientX - pointer.lastX, e.clientY - pointer.lastY);
      pointer.lastX = e.clientX;
      pointer.lastY = e.clientY;
      pointer.clientX = e.clientX;
      pointer.clientY = e.clientY;
      pointer.active = true;
      updatePointerWorld(e.clientX, e.clientY);

      const m = modeRef.current;
      if (m === 'minimal' || prefersReduced) return;

      const normX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const normY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      const clamped = computeClampedParallax(normX, normY, m === 'calm' ? 0.42 : 1.0);

      gsap.to(parallaxState, {
        ...clamped,
        duration: 1.15,
        ease: 'power2.out',
        overwrite: 'auto',
      });

      const pal = interpolateMoodPalette(hourRef.current);
      const currentAspect = width / Math.max(1, height);
      if (!pal.isNight && fox.state.celebrateTimer <= 0 && currentAspect >= 0.65) {
        fox.state.targetX = clampFoxXForAspect(pointer.worldX, currentAspect);
      }
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    // Trigger joyful fox hop & wind gust on event creation
    triggerCelebrateRef.current = () => {
      if (modeRef.current === 'minimal' || prefersReduced) return;
      fox.state.celebrateTimer = 2.6;
      gsap.fromTo(
        gustMod,
        { boost: 0.7 },
        { boost: 0, duration: 2.2, ease: 'power2.out', overwrite: 'auto' }
      );
    };

    // GSAP natural rolling wind gust pulses every few seconds
    const gustInterval = window.setInterval(() => {
      if (destroyed || modeRef.current === 'minimal' || prefersReduced || document.hidden) return;
      gsap.fromTo(
        gustMod,
        { boost: 0.05 },
        { boost: 0.42, duration: 2.4, yoyo: true, repeat: 1, ease: 'sine.inOut', overwrite: 'auto' }
      );
    }, 6200);

    let currentPalette = interpolateMoodPalette(hourRef.current);

    const applyMoodVisuals = () => {
      currentPalette = interpolateMoodPalette(hourRef.current);
      const m = modeRef.current;
      const isMinimal = m === 'minimal';

      renderer.toneMappingExposure = currentPalette.exposure;

      // Sky dome gradient + solar/lunar/stars
      environment.skyMat.uniforms.uSkyZenith.value.set(currentPalette.skyZenith);
      environment.skyMat.uniforms.uSkyMid.value.set(currentPalette.skyMid);
      environment.skyMat.uniforms.uSkyHorizon.value.set(currentPalette.skyHorizon);
      environment.skyMat.uniforms.uSkyGround.value.set(currentPalette.skyGround);
      environment.skyMat.uniforms.uSunDir.value
        .set(...currentPalette.sunDirection)
        .normalize();
      environment.skyMat.uniforms.uSunColor.value.set(currentPalette.sunColor);
      environment.skyMat.uniforms.uStarIntensity.value = currentPalette.starIntensity;
      environment.skyMat.uniforms.uMoonGlow.value = currentPalette.moonGlow;

      // FogExp2 matched cleanly to horizon color
      _tmpFog.set(currentPalette.fogColor);
      fog.color.copy(_tmpFog);
      fog.density = currentPalette.fogDensity;

      // Lights
      _tmpSun.set(currentPalette.sunColor);
      sunLight.color.copy(_tmpSun);
      sunLight.intensity = currentPalette.sunIntensity;
      sunLight.position.set(
        currentPalette.sunDirection[0] * 32,
        Math.max(6, currentPalette.sunDirection[1] * 32),
        currentPalette.sunDirection[2] * 32
      );

      _tmpHemiSky.set(currentPalette.hemiSkyColor);
      _tmpHemiGround.set(currentPalette.hemiGroundColor);
      hemiLight.color.copy(_tmpHemiSky);
      hemiLight.groundColor.copy(_tmpHemiGround);
      hemiLight.intensity = currentPalette.hemiIntensity;

      // Rim, dapple, mushrooms, volumetric godrays
      windUniforms.uRimColor.value.set(currentPalette.rimColor);
      windUniforms.uRimStrength.value = isMinimal ? 0.45 : 1.0;

      dappleUniforms.uDappleColor.value.set(currentPalette.godrayColor);
      dappleUniforms.uDappleIntensity.value = currentPalette.isNight ? 0.05 : 0.72;

      environment.godrayGroup.visible = !isMinimal && currentPalette.godrayIntensity > 0.05;
      environment.godrayMat.uniforms.uColor.value.set(currentPalette.godrayColor);
      environment.godrayMat.uniforms.uIntensity.value =
        currentPalette.godrayIntensity * (m === 'calm' ? 0.65 : 1.0);

      const glowT = THREE.MathUtils.smoothstep(currentPalette.mushroomGlow, 0.3, 0.95);
      environment.mushroomCapMat.color
        .setHex(0xb89b78)
        .lerp(_tmpSun.setHex(0x2fdac4), glowT);
      environment.mushroomCapMat.emissiveIntensity = glowT * 1.85;
      environment.mushroomHaloMat.opacity = glowT * 0.34;

      // Drifting valley mist separation tuned gently per mood
      environment.mistMat.uniforms.uColor.value.set(currentPalette.fogColor);
      environment.mistMat.uniforms.uOpacity.value = isMinimal
        ? 0.14
        : currentPalette.isNight
          ? 0.18
          : currentPalette.phase === 'morning'
            ? 0.38
            : currentPalette.phase === 'sunset'
              ? 0.28
              : 0.22;

      // Blend fox fur softly into ambient lighting (no overly bright neon-orange fox at night)
      if (currentPalette.isNight) {
        fox.materials.fur.color.setHex(0x8c563c);
        fox.materials.cream.color.setHex(0x9fb0ba);
        fox.materials.fur.envMapIntensity = 0.08;
        fox.materials.cream.envMapIntensity = 0.06;
      } else if (currentPalette.phase === 'sunset') {
        fox.materials.fur.color.setHex(0xc95e2c);
        fox.materials.cream.color.setHex(0xe8d0b6);
        fox.materials.fur.envMapIntensity = 0.22;
        fox.materials.cream.envMapIntensity = 0.18;
      } else {
        fox.materials.fur.color.setHex(0xd46026);
        fox.materials.cream.color.setHex(0xf2e8d4);
        fox.materials.fur.envMapIntensity = 0.26;
        fox.materials.cream.envMapIntensity = 0.2;
      }

      // Atmospheric tint on 4 distant ridges (progressive aerial depth into sky horizon)
      const ridgeBaseColors = [0x22464b, 0x2f5a63, 0x426f7e, 0x5c899c];
      const ridgeFogMix = [0.24, 0.36, 0.5, 0.66];
      environment.mountainMats.forEach((mat, idx) => {
        mat.color
          .setHex(ridgeBaseColors[idx] ?? 0x426f7e)
          .lerp(_tmpFog, ridgeFogMix[idx] ?? 0.4);
      });
    };

    let lastTimeMs = performance.now();
    let elapsedSec = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (destroyed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            timeoutId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            timeoutId = window.setTimeout(cb, 80);
          }
        };
        timeoutId = window.setTimeout(poll, 5);
      } else {
        timeoutId = window.setTimeout(cb, 80);
      }
    }

    const renderSingleFrame = (dt: number) => {
      const m = modeRef.current;
      const animated = m !== 'minimal' && !prefersReduced;
      const calm = m === 'calm';

      if (animated) {
        elapsedSec += dt;
      }

      const modeWindScale = !animated ? 0.15 : calm ? 0.45 : 1.0;
      const gust = computeWindGust(elapsedSec, modeWindScale) + (animated ? gustMod.boost : 0);

      windUniforms.uTime.value = elapsedSec;
      windUniforms.uGustStrength.value = gust;
      dappleUniforms.uTime.value = elapsedSec;
      environment.skyMat.uniforms.uTime.value = elapsedSec;
      environment.mistMat.uniforms.uTime.value = elapsedSec;
      environment.godrayMat.uniforms.uTime.value = elapsedSec;

      const aspect = width / Math.max(1, height);
      const baseCam = getForestCameraPosition(aspect);

      // Update camera 2.5D parallax gently (never clips edges)
      camera.position.set(
        baseCam[0] + parallaxState.camOffsetX,
        baseCam[1] + parallaxState.camOffsetY,
        baseCam[2]
      );
      camera.lookAt(
        FOREST_CAMERA_BASE_LOOK[0] + parallaxState.lookOffsetX,
        FOREST_CAMERA_BASE_LOOK[1] + parallaxState.lookOffsetY,
        FOREST_CAMERA_BASE_LOOK[2]
      );

      // Update living creatures
      fox.root.visible = !isMinimalMode();
      if (fox.root.visible) {
        updateFoxCompanion(
          fox,
          animated ? dt : 0.016,
          elapsedSec,
          pointer.worldX,
          pointer.worldY,
          currentPalette.isNight,
          calm,
          aspect
        );
      }

      updateSongbirdFlock(
        birds,
        animated ? dt : 0,
        elapsedSec,
        camera,
        width,
        height,
        pointer.clientX,
        pointer.clientY,
        perchRectRef.current,
        currentPalette.isNight || !animated,
        calm
      );

      pointer.speed *= Math.max(0, 1 - dt * 3.0);
      butterflies.update(
        animated ? dt : 0,
        elapsedSec,
        pointer.worldX,
        pointer.worldY,
        pointer.speed,
        pointer.active,
        animated && !calm && !currentPalette.isNight
      );

      particles.update(
        animated ? dt : 0,
        elapsedSec,
        gust,
        currentPalette.leafIntensity * (calm ? 0.5 : 1),
        currentPalette.pollenIntensity * (calm ? 0.5 : 1),
        currentPalette.fireflyIntensity * (calm ? 0.65 : 1),
        animated
      );

      renderer.render(scene, camera);
    };

    const isMinimalMode = () => modeRef.current === 'minimal';

    let loopActive = false;
    const stopLoop = () => {
      loopActive = false;
      cancelAnimationFrame(rafId);
      clearTimeout(timeoutId);
    };

    const tick = () => {
      if (destroyed || !loopActive) return;
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTimeMs) / 1000));
      lastTimeMs = now;

      renderSingleFrame(dt);

      if (!loopActive || destroyed) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    const startOrRender = () => {
      applyMoodVisuals();
      const animated = modeRef.current !== 'minimal' && !prefersReduced && !document.hidden;
      if (!animated) {
        stopLoop();
        renderSingleFrame(0);
      } else if (!loopActive) {
        loopActive = true;
        lastTimeMs = performance.now();
        tick();
      }
    };

    syncMoodRef.current = startOrRender;

    const handleResize = () => {
      if (destroyed) return;
      width = Math.max(320, host.clientWidth || window.innerWidth);
      height = Math.max(320, host.clientHeight || window.innerHeight);
      camera.aspect = width / height;
      camera.fov = getForestCameraFov(width / height);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderSingleFrame(0);
    };
    window.addEventListener('resize', handleResize);

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startOrRender();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const handleReducedChange = (ev: MediaQueryListEvent) => {
      prefersReduced = ev.matches;
      startOrRender();
    };
    reducedMotionQuery.addEventListener('change', handleReducedChange);

    // Boot scene cleanly
    startOrRender();

    return () => {
      destroyed = true;
      stopLoop();
      window.clearInterval(gustInterval);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reducedMotionQuery.removeEventListener('change', handleReducedChange);
      gsap.killTweensOf(parallaxState);
      gsap.killTweensOf(gustMod);
      fox.dispose();
      birds.forEach((b) => b.dispose());
      butterflies.dispose();
      particles.dispose();
      environment.dispose();
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  const mood = interpolateMoodPalette(hour);

  return (
    <div
      ref={mountRef}
      data-testid="forest-stage"
      data-forest-mode={mode}
      data-time-phase={mood.phase}
      data-mood-label={mood.label}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
    />
  );
}
