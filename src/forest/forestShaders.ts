import * as THREE from 'three';

export interface WindUniforms {
  uTime: { value: number };
  uGustStrength: { value: number };
  uRimColor: { value: THREE.Color };
  uRimStrength: { value: number };
}

export interface GroundDappleUniforms {
  uTime: { value: number };
  uDappleColor: { value: THREE.Color };
  uDappleIntensity: { value: number };
}

export interface WoodlandTextures {
  toonGradient: THREE.DataTexture;
  groundAlbedo: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  barkAlbedo: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  birchAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  leafSprite: THREE.CanvasTexture;
  dispose: () => void;
}

const GLSL_WIND_NOISE = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float fbmWind(vec2 p) {
    float v = 0.0;
    v += 0.65 * valueNoise(p);
    v += 0.35 * valueNoise(p * 2.13 + vec2(4.7, 1.9));
    return v;
  }
`;

/**
 * Generates all procedural textures and cel-shading LUTs with proper colorSpace and anisotropy.
 */
export function createWoodlandTextures(maxAnisotropy: number): WoodlandTextures {
  // Painterly smooth-stepped 64-step cel-gradient texture (soft velvet transitions)
  const lutWidth = 64;
  const lutData = new Uint8Array(lutWidth);
  for (let i = 0; i < lutWidth; i++) {
    const t = i / (lutWidth - 1);
    const smooth = t * t * (3 - 2 * t);
    // Gentle artistic stepping mixed with smooth falloff
    const banded = Math.round(smooth * 5) / 5;
    const val = 0.4 + (smooth * 0.72 + banded * 0.28) * 0.6;
    lutData[i] = Math.min(255, Math.round(val * 255));
  }
  const toonGradient = new THREE.DataTexture(lutData, lutWidth, 1, THREE.RedFormat);
  toonGradient.minFilter = THREE.LinearFilter;
  toonGradient.magFilter = THREE.LinearFilter;
  toonGradient.needsUpdate = true;

  // Velvety seamless woodland moss albedo + subtle bump (no harsh polka dots!)
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 512;
  gCanvas.height = 512;
  const gCtx = gCanvas.getContext('2d')!;
  gCtx.fillStyle = '#365c36';
  gCtx.fillRect(0, 0, 512, 512);

  const gbCanvas = document.createElement('canvas');
  gbCanvas.width = 512;
  gbCanvas.height = 512;
  const gbCtx = gbCanvas.getContext('2d')!;
  gbCtx.fillStyle = '#808080';
  gbCtx.fillRect(0, 0, 512, 512);

  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Large soft overlapping moss washes
  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 24 + rand() * 52;
    const tone = rand();
    const rgb =
      tone > 0.66
        ? '86, 130, 68'
        : tone > 0.32
          ? '46, 86, 48'
          : '28, 58, 36';
    const bv = Math.round(108 + tone * 46);

    for (const ox of [-512, 0, 512]) {
      if (ox === -512 && x + r < 512) continue;
      if (ox === 512 && x - r > 0) continue;
      for (const oy of [-512, 0, 512]) {
        if (oy === -512 && y + r < 512) continue;
        if (oy === 512 && y - r > 0) continue;
        const grad = gCtx.createRadialGradient(x + ox, y + oy, 2, x + ox, y + oy, r);
        grad.addColorStop(0, `rgba(${rgb}, 0.16)`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        gCtx.fillStyle = grad;
        gCtx.beginPath();
        gCtx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        gCtx.fill();

        const bGrad = gbCtx.createRadialGradient(x + ox, y + oy, 2, x + ox, y + oy, r * 0.9);
        bGrad.addColorStop(0, `rgba(${bv}, ${bv}, ${bv}, 0.18)`);
        bGrad.addColorStop(1, `rgba(${bv}, ${bv}, ${bv}, 0)`);
        gbCtx.fillStyle = bGrad;
        gbCtx.beginPath();
        gbCtx.arc(x + ox, y + oy, r * 0.9, 0, Math.PI * 2);
        gbCtx.fill();
      }
    }
  }

  // Fine painterly grass-stroke micro texture
  for (let i = 0; i < 2400; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 5 + rand() * 9;
    const angle = -Math.PI / 2 + (rand() - 0.5) * 0.8;
    const light = rand();
    gCtx.strokeStyle =
      light > 0.65
        ? 'rgba(116, 158, 84, 0.24)'
        : light > 0.3
          ? 'rgba(62, 102, 54, 0.28)'
          : 'rgba(26, 52, 32, 0.26)';
    gCtx.lineWidth = 1.2 + rand() * 1.1;
    gCtx.beginPath();
    gCtx.moveTo(x, y);
    gCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    gCtx.stroke();
  }

  const groundAlbedo = new THREE.CanvasTexture(gCanvas);
  groundAlbedo.colorSpace = THREE.SRGBColorSpace;
  groundAlbedo.wrapS = groundAlbedo.wrapT = THREE.RepeatWrapping;
  groundAlbedo.repeat.set(9, 9);
  groundAlbedo.anisotropy = maxAnisotropy;

  const groundBump = new THREE.CanvasTexture(gbCanvas);
  groundBump.wrapS = groundBump.wrapT = THREE.RepeatWrapping;
  groundBump.repeat.set(9, 9);
  groundBump.anisotropy = maxAnisotropy;

  // Cedar / Oak painterly bark texture + bump (high-resolution vertical organic strokes)
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 512;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#5c4331';
  bCtx.fillRect(0, 0, 512, 512);

  const bbCanvas = document.createElement('canvas');
  bbCanvas.width = 512;
  bbCanvas.height = 512;
  const bbCtx = bbCanvas.getContext('2d')!;
  bbCtx.fillStyle = '#808080';
  bbCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const w = 2 + rand() * 5;
    const h = 48 + rand() * 160;
    const dark = rand() > 0.45;
    bCtx.strokeStyle = dark ? 'rgba(38, 25, 17, 0.34)' : 'rgba(124, 96, 72, 0.28)';
    bCtx.lineWidth = w;
    bCtx.lineCap = 'round';
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.quadraticCurveTo(x + (rand() - 0.5) * 8, y + h * 0.5, x + (rand() - 0.5) * 5, y + h);
    bCtx.stroke();

    bbCtx.strokeStyle = dark ? 'rgba(55, 55, 55, 0.42)' : 'rgba(195, 195, 195, 0.35)';
    bbCtx.lineWidth = w;
    bbCtx.lineCap = 'round';
    bbCtx.beginPath();
    bbCtx.moveTo(x, y);
    bbCtx.lineTo(x, y + h);
    bbCtx.stroke();
  }
  // Soft painterly moss gradients on bark
  for (let i = 0; i < 42; i++) {
    const mx = rand() * 512;
    const my = rand() * 512;
    const grad = bCtx.createRadialGradient(mx, my, 2, mx, my, 18 + rand() * 24);
    grad.addColorStop(0, 'rgba(72, 114, 62, 0.3)');
    grad.addColorStop(1, 'rgba(72, 114, 62, 0)');
    bCtx.fillStyle = grad;
    bCtx.beginPath();
    bCtx.arc(mx, my, 42, 0, Math.PI * 2);
    bCtx.fill();
  }

  const barkAlbedo = new THREE.CanvasTexture(bCanvas);
  barkAlbedo.colorSpace = THREE.SRGBColorSpace;
  barkAlbedo.wrapS = barkAlbedo.wrapT = THREE.RepeatWrapping;
  barkAlbedo.repeat.set(2, 2);
  barkAlbedo.anisotropy = maxAnisotropy;

  const barkBump = new THREE.CanvasTexture(bbCanvas);
  barkBump.wrapS = barkBump.wrapT = THREE.RepeatWrapping;
  barkBump.repeat.set(2, 2);
  barkBump.anisotropy = maxAnisotropy;

  // Silver birch bark with warm cream base, soft mossy shadow toward base, and tapered organic lenticels
  const brCanvas = document.createElement('canvas');
  brCanvas.width = 256;
  brCanvas.height = 512;
  const brCtx = brCanvas.getContext('2d')!;
  const brGrad = brCtx.createLinearGradient(0, 0, 0, 512);
  brGrad.addColorStop(0, '#ebe7de');
  brGrad.addColorStop(0.7, '#dfd9ce');
  brGrad.addColorStop(1, '#c3bfb2');
  brCtx.fillStyle = brGrad;
  brCtx.fillRect(0, 0, 256, 512);
  // Soft horizontal wood paper bands
  for (let i = 0; i < 48; i++) {
    const y = rand() * 512;
    const h = 4 + rand() * 14;
    brCtx.fillStyle = rand() > 0.5 ? 'rgba(182, 174, 158, 0.16)' : 'rgba(255, 252, 245, 0.18)';
    brCtx.fillRect(0, y, 256, h);
  }
  // Tapered diamond-like birch lenticels & delicate bark knots
  for (let i = 0; i < 95; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    const w = 14 + rand() * 44;
    const h = 1.1 + rand() * 1.9;
    brCtx.fillStyle = rand() > 0.25 ? 'rgba(62, 58, 52, 0.45)' : 'rgba(96, 90, 82, 0.28)';
    brCtx.beginPath();
    brCtx.moveTo(x - w * 0.5, y);
    brCtx.quadraticCurveTo(x, y - h, x + w * 0.5, y);
    brCtx.quadraticCurveTo(x, y + h, x - w * 0.5, y);
    brCtx.fill();
  }
  const birchAlbedo = new THREE.CanvasTexture(brCanvas);
  birchAlbedo.colorSpace = THREE.SRGBColorSpace;
  birchAlbedo.wrapS = birchAlbedo.wrapT = THREE.RepeatWrapping;
  birchAlbedo.anisotropy = maxAnisotropy;

  // Soft radial contact shadow
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 128;
  csCanvas.height = 128;
  const csCtx = csCanvas.getContext('2d')!;
  const cGrad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  cGrad.addColorStop(0, 'rgba(10, 22, 16, 0.85)');
  cGrad.addColorStop(0.55, 'rgba(10, 22, 16, 0.36)');
  cGrad.addColorStop(1, 'rgba(10, 22, 16, 0)');
  csCtx.fillStyle = cGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // Glowing soft particle sprite with delicate radial falloff
  const pgCanvas = document.createElement('canvas');
  pgCanvas.width = 64;
  pgCanvas.height = 64;
  const pgCtx = pgCanvas.getContext('2d')!;
  const pGrad = pgCtx.createRadialGradient(32, 32, 1, 32, 32, 30);
  pGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  pGrad.addColorStop(0.22, 'rgba(255, 255, 255, 0.65)');
  pGrad.addColorStop(0.58, 'rgba(255, 255, 255, 0.14)');
  pGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  pgCtx.fillStyle = pGrad;
  pgCtx.fillRect(0, 0, 64, 64);
  const particleGlow = new THREE.CanvasTexture(pgCanvas);
  particleGlow.colorSpace = THREE.SRGBColorSpace;

  // Drifting leaf sprite
  const lfCanvas = document.createElement('canvas');
  lfCanvas.width = 64;
  lfCanvas.height = 64;
  const lfCtx = lfCanvas.getContext('2d')!;
  lfCtx.translate(32, 32);
  lfCtx.rotate(-0.4);
  lfCtx.fillStyle = '#ffffff';
  lfCtx.beginPath();
  lfCtx.moveTo(-22, 0);
  lfCtx.quadraticCurveTo(-4, -15, 22, 0);
  lfCtx.quadraticCurveTo(-4, 15, -22, 0);
  lfCtx.fill();
  lfCtx.strokeStyle = 'rgba(180, 130, 80, 0.55)';
  lfCtx.lineWidth = 1.6;
  lfCtx.beginPath();
  lfCtx.moveTo(-18, 0);
  lfCtx.lineTo(18, 0);
  lfCtx.stroke();
  const leafSprite = new THREE.CanvasTexture(lfCanvas);
  leafSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    toonGradient,
    groundAlbedo,
    groundBump,
    barkAlbedo,
    barkBump,
    birchAlbedo,
    contactShadow,
    particleGlow,
    leafSprite,
    dispose: () => {
      toonGradient.dispose();
      groundAlbedo.dispose();
      groundBump.dispose();
      barkAlbedo.dispose();
      barkBump.dispose();
      birchAlbedo.dispose();
      contactShadow.dispose();
      particleGlow.dispose();
      leafSprite.dispose();
    },
  };
}

/**
 * Custom GLSL Sky-Dome Gradient Shader with solar/lunar aureole, twinkling stars, and dusk glow.
 */
export function createSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSkyZenith: { value: new THREE.Color('#2E77B2') },
      uSkyMid: { value: new THREE.Color('#7BBCE0') },
      uSkyHorizon: { value: new THREE.Color('#DDF0D8') },
      uSkyGround: { value: new THREE.Color('#98C7A1') },
      uSunDir: { value: new THREE.Vector3(0.32, 0.68, -0.66).normalize() },
      uSunColor: { value: new THREE.Color('#FFF4D6') },
      uStarIntensity: { value: 0 },
      uMoonGlow: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyMid;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyGround;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uStarIntensity;
      uniform float uMoonGlow;
      varying vec3 vWorldDir;

      float starHash(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;

        vec3 col;
        if (h >= 0.0) {
          float tLow = smoothstep(0.0, 0.24, h);
          float tHigh = smoothstep(0.22, 0.78, h);
          col = mix(uSkyHorizon, uSkyMid, tLow);
          col = mix(col, uSkyZenith, tHigh);
        } else {
          col = mix(uSkyHorizon, uSkyGround, smoothstep(0.0, -0.35, h));
        }

        // Solar / Atmospheric Mie glow (Alto-inspired wide horizon scatter + soft core)
        float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
        float horizonBand = exp(-abs(dir.y) * 6.5) * pow(sunDot, 2.2) * 0.24;
        float hazeGlow = pow(sunDot, 5.5) * 0.3;
        float coreGlow = pow(sunDot, 36.0) * 0.55 * (1.0 - uMoonGlow * 0.75);
        col += uSunColor * (horizonBand + hazeGlow + coreGlow);

        // Crescent Moon in night mood (lifted cleanly above central mountain saddle)
        if (uMoonGlow > 0.01 && h > 0.0) {
          vec3 moonDir = normalize(vec3(-0.04, 0.285, -0.958));
          float mDist = length(dir - moonDir);
          float cutDist = length(dir - normalize(moonDir + vec3(0.017, 0.008, 0.0)));
          float disc = smoothstep(0.036, 0.032, mDist);
          float bite = smoothstep(0.033, 0.029, cutDist);
          float crescent = clamp(disc - bite, 0.0, 1.0);
          float halo = exp(-mDist * 11.0) * 0.38;
          col += vec3(0.88, 0.96, 1.0) * (crescent * 1.15 + halo) * uMoonGlow;
        }

        // Crisp multi-magnitude starry sky
        if (uStarIntensity > 0.01 && h > 0.05) {
          vec3 grid = floor(dir * 210.0);
          float n = starHash(grid);
          if (n > 0.985) {
            vec3 cellCenter = normalize(grid + 0.5);
            float d = length(dir - cellCenter) * 210.0;
            float twinkle = 0.6 + 0.4 * sin(uTime * (1.4 + fract(n * 31.7) * 2.2) + n * 40.0);
            float mag = 0.45 + 0.75 * smoothstep(0.985, 0.999, n);
            float starSpot = smoothstep(0.32, 0.02, d) * twinkle * mag * smoothstep(0.05, 0.22, h);
            vec3 starCol = mix(vec3(0.82, 0.92, 1.0), vec3(1.0, 0.95, 0.85), fract(n * 73.1));
            col += starCol * starSpot * uStarIntensity * 1.25;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Soft drifting valley mist veil separating mountain silhouettes and midground evergreens.
 */
export function createValleyMistMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#DDF0E2') },
      uOpacity: { value: 0.32 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      ${GLSL_WIND_NOISE}

      void main() {
        float drift = fbmWind(vec2(vUv.x * 4.5 + uTime * 0.03, vUv.y * 2.2));
        float vertical = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.2, vUv.y);
        float edges = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        float alpha = vertical * edges * (0.55 + drift * 0.45) * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/**
 * Volumetric sunbeam shader with smooth Fresnel edge fade and dust shimmer.
 */
export function createVolumetricGodrayMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#FFF6CE') },
      uIntensity: { value: 0.62 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.2);
        float verticalFade = smoothstep(0.0, 0.38, vUv.y) * smoothstep(1.0, 0.42, vUv.y);
        float curtain = 0.76 + 0.24 * sin(vUv.x * 12.566 + uTime * 0.4);
        float alpha = fresnel * verticalFade * curtain * uIntensity * 0.115;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

export interface WindShaderOptions {
  minY: number;
  maxY: number;
  swayScale: number;
  weightPower?: number;
  rimStrength?: number;
  flutterFreq?: number;
}

/**
 * Injects multi-octave wind displacement (weighted by local vertex height) and stylized
 * atmospheric rim lighting into MeshToonMaterial / MeshStandardMaterial via onBeforeCompile.
 */
export function applyWindAndRimShader(
  material: THREE.MeshToonMaterial | THREE.MeshStandardMaterial,
  sharedUniforms: WindUniforms,
  opts: WindShaderOptions
): void {
  const {
    minY,
    maxY,
    swayScale,
    weightPower = 1.65,
    rimStrength = 0.24,
    flutterFreq = 2.4,
  } = opts;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uGustStrength = sharedUniforms.uGustStrength;
    shader.uniforms.uRimColor = sharedUniforms.uRimColor;
    shader.uniforms.uRimStrength = sharedUniforms.uRimStrength;

    shader.vertexShader =
      /* glsl */ `
      uniform float uTime;
      uniform float uGustStrength;
      ${GLSL_WIND_NOISE}
    ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      /* glsl */ `
      #include <begin_vertex>
      float hNorm = clamp((position.y - (${minY.toFixed(4)})) / max(0.001, (${(maxY - minY).toFixed(4)})), 0.0, 1.0);
      float windWeight = pow(hNorm, ${weightPower.toFixed(3)});
      vec2 worldSeed = vec2(modelMatrix[3][0], modelMatrix[3][2]);
      #ifdef USE_INSTANCING
        worldSeed = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
      #endif
      float gustField = fbmWind(worldSeed * 0.14 + vec2(uTime * 0.36, -uTime * 0.18));
      float micro = sin(uTime * ${flutterFreq.toFixed(2)} + position.x * 3.1 + position.z * 2.7 + worldSeed.x * 0.7);
      float bend = (gustField * 1.45 - 0.35) * uGustStrength * ${swayScale.toFixed(4)} * windWeight;
      transformed.x += bend + micro * ${ (swayScale * 0.16).toFixed(4) } * uGustStrength * windWeight;
      transformed.z += bend * 0.42 + cos(uTime * ${(flutterFreq * 0.85).toFixed(2)} + worldSeed.y) * ${(swayScale * 0.1).toFixed(4)} * uGustStrength * windWeight;
      transformed.y -= abs(bend) * 0.12 * windWeight;
    `
    );

    if (rimStrength > 0) {
      shader.fragmentShader =
        /* glsl */ `
        uniform vec3 uRimColor;
        uniform float uRimStrength;
      ` + shader.fragmentShader;

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        #include <dithering_fragment>
        vec3 rimViewDir = normalize(vViewPosition);
        float rimAmount = pow(1.0 - max(0.0, dot(normalize(normal), rimViewDir)), 2.8);
        gl_FragColor.rgb += uRimColor * rimAmount * uRimStrength * ${rimStrength.toFixed(3)};
      `
      );
    }
  };
  material.customProgramCacheKey = () =>
    `wind_rim_${minY.toFixed(2)}_${maxY.toFixed(2)}_${swayScale.toFixed(2)}_${rimStrength.toFixed(2)}`;
}

/**
 * Projects animated sunlit canopy light dapples across the mossy forest floor.
 */
export function applyDappledGroundShader(
  material: THREE.MeshToonMaterial | THREE.MeshStandardMaterial,
  uniforms: GroundDappleUniforms
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uDappleColor = uniforms.uDappleColor;
    shader.uniforms.uDappleIntensity = uniforms.uDappleIntensity;

    shader.vertexShader =
      /* glsl */ `
      varying vec3 vGroundWorldPos;
    ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      /* glsl */ `
      #include <worldpos_vertex>
      vGroundWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
    `
    );

    shader.fragmentShader =
      /* glsl */ `
      uniform float uTime;
      uniform vec3 uDappleColor;
      uniform float uDappleIntensity;
      varying vec3 vGroundWorldPos;
      ${GLSL_WIND_NOISE}
    ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      /* glsl */ `
      #include <color_fragment>
      // Softly blended organic woodland footpath mask synchronized with footpathZAt(x)
      float pathCenterZ = 4.85 + sin(vGroundWorldPos.x * 0.24 + 0.2) * 0.46;
      float pathEdgeNoise = fbmWind(vGroundWorldPos.xz * 1.55) * 0.4 - 0.2;
      float distFromPath = abs(vGroundWorldPos.z - pathCenterZ) + pathEdgeNoise;
      float pathMask = 1.0 - smoothstep(0.3, 0.94, distFromPath);
      float pebbleNoise = valueNoise(vGroundWorldPos.xz * 6.8);
      vec3 dirtColor = mix(vec3(0.25, 0.2, 0.14), vec3(0.38, 0.31, 0.22), pebbleNoise);
      diffuseColor.rgb = mix(diffuseColor.rgb, dirtColor, pathMask * 0.86);

      // Painterly warm/cool meadow patches + gentle ambient occlusion under tree groves
      float meadowPatch = fbmWind(vGroundWorldPos.xz * 0.22 + vec2(3.1, -1.7));
      diffuseColor.rgb *= mix(0.86, 1.12, meadowPatch);
      float bankAO = smoothstep(4.5, 11.5, abs(vGroundWorldPos.x));
      float backDark = smoothstep(-1.5, -15.0, vGroundWorldPos.z);
      diffuseColor.rgb *= (1.0 - backDark * 0.24 - bankAO * 0.14);

      // Animated sunlit canopy dappled light pools
      float n1 = fbmWind(vGroundWorldPos.xz * 0.28 + vec2(uTime * 0.08, uTime * 0.04));
      float dapple = smoothstep(0.46, 0.74, n1);
      float clearingFocus = exp(-dot(vGroundWorldPos.xz - vec2(0.0, 4.6), vGroundWorldPos.xz - vec2(0.0, 4.6)) * 0.018);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.08 + uDappleColor * 0.2, dapple * uDappleIntensity * (0.35 + clearingFocus * 0.65));
    `
    );
  };
  material.customProgramCacheKey = () => 'dappled_ground_v3';
}

/**
 * Custom wing-flap vertex shader driven by uFlapSpeed for soaring & perching songbirds.
 */
export function applyBirdFlapShader(
  material: THREE.MeshToonMaterial,
  uniforms: {
    uTime: { value: number };
    uFlapSpeed: { value: number };
    uFlapAmp: { value: number };
    uPhase: { value: number };
  }
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uFlapSpeed = uniforms.uFlapSpeed;
    shader.uniforms.uFlapAmp = uniforms.uFlapAmp;
    shader.uniforms.uPhase = uniforms.uPhase;

    shader.vertexShader =
      /* glsl */ `
      uniform float uTime;
      uniform float uFlapSpeed;
      uniform float uFlapAmp;
      uniform float uPhase;
    ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      /* glsl */ `
      #include <begin_vertex>
      float wingSpan = clamp((abs(position.x) - 0.04) * 2.2, 0.0, 1.0);
      float flapWave = sin(uTime * uFlapSpeed + uPhase);
      transformed.y += flapWave * wingSpan * uFlapAmp;
      transformed.z += cos(uTime * uFlapSpeed + uPhase) * wingSpan * uFlapAmp * 0.22;
    `
    );
  };
  material.customProgramCacheKey = () => `bird_flap_${uniforms.uPhase.value.toFixed(2)}`;
}
