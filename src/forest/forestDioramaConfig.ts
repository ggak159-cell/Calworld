import type { TimeOverride, TimePhase } from '../types/calendar';

export interface ForestMoodPalette {
  phase: TimePhase;
  label: string;
  isNight: boolean;
  skyZenith: string;
  skyMid: string;
  skyHorizon: string;
  skyGround: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunDirection: [number, number, number];
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  rimColor: string;
  godrayColor: string;
  godrayIntensity: number;
  starIntensity: number;
  moonGlow: number;
  fireflyIntensity: number;
  pollenIntensity: number;
  leafIntensity: number;
  mushroomGlow: number;
  exposure: number;
}

export const FOREST_CAMERA_FOV = 38;
export const FOREST_CAMERA_BASE_POS: [number, number, number] = [0, 3.15, 17.5];
export const FOREST_CAMERA_BASE_LOOK: [number, number, number] = [0, 2.25, -4.0];

/**
 * Keeps the illustrated woodland readable on narrow screens. A wider vertical
 * field of view gives portrait layouts more of the scene instead of magnifying
 * the central pines and cropping the companion at the edge.
 */
export function getForestCameraFov(aspect: number): number {
  if (aspect < 0.55) return 56;
  if (aspect < 0.8) return 48;
  if (aspect < 1.15) return 42;
  return FOREST_CAMERA_FOV;
}

/**
 * Deterministic rolling forest terrain height field.
 * Keeps the central foreground clearing gently cradled for the footpath and fox,
 * while flanking woodland banks and distant hills rise naturally.
 */
export function groundHeightAt(x: number, z: number): number {
  // Subtle clearing depression near foreground center (x in [-6, 6], z in [1.5, 8])
  const clearingMask =
    Math.exp(-(x * x) / 48) * Math.exp(-((z - 4.6) * (z - 4.6)) / 18);

  // Side woodland banks rise gently off left & right flanks
  const bankRise = Math.max(0, Math.abs(x) - 5.2) * 0.14;

  // Back slope rolls upward gently into the pine ridges
  const backRise = z < -4 ? Math.min(4.8, (-4 - z) * 0.12) : 0;

  // Organic multi-frequency meadow undulations
  const undulation =
    Math.sin(x * 0.28 + 0.4) * Math.cos(z * 0.24 - 0.3) * 0.26 +
    Math.sin(x * 0.65 - z * 0.45) * 0.08;

  const base = -0.82 + bankRise + backRise + undulation * (1 - clearingMask * 0.68);
  return base - clearingMask * 0.16;
}

/**
 * Foreground mossy footpath Z coordinate along X so the fox follows a natural trail.
 */
export function footpathZAt(x: number): number {
  return 4.85 + Math.sin(x * 0.26) * 0.42;
}

/**
 * Clamps mouse-driven 2.5D diorama camera offsets so world edges never clip out of frame.
 */
export function computeClampedParallax(
  normX: number,
  normY: number,
  strength: number
): { camOffsetX: number; camOffsetY: number; lookOffsetX: number; lookOffsetY: number } {
  const cx = Math.max(-1, Math.min(1, normX)) * strength;
  const cy = Math.max(-1, Math.min(1, normY)) * strength;
  return {
    camOffsetX: Math.max(-0.95, Math.min(0.95, cx * 0.92)),
    camOffsetY: Math.max(-0.34, Math.min(0.38, -cy * 0.34)),
    lookOffsetX: Math.max(-0.55, Math.min(0.55, cx * 0.45)),
    lookOffsetY: Math.max(-0.22, Math.min(0.25, -cy * 0.18)),
  };
}

/**
 * Computes smooth rolling wind gust strength from elapsed time.
 */
export function computeWindGust(elapsedSec: number, modeScale: number): number {
  const waveA = Math.sin(elapsedSec * 0.42) * 0.5 + 0.5;
  const waveB = Math.sin(elapsedSec * 1.13 + 1.4) * 0.5 + 0.5;
  const gust = 0.32 + waveA * 0.44 + waveB * 0.24;
  return gust * modeScale;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function lerpHexColor(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [lerpNum(r1, r2, t), lerpNum(g1, g2, t), lerpNum(b1, b2, t)]
      .map((v) => clamp(v).toString(16).padStart(2, '0'))
      .join('')
  );
}

const MOOD_PRESETS: Record<TimePhase, ForestMoodPalette> = {
  morning: {
    phase: 'morning',
    label: 'Morning Mist',
    isNight: false,
    skyZenith: '#3F7FA3',
    skyMid: '#8EC4D4',
    skyHorizon: '#F6DFB6',
    skyGround: '#AEC9B4',
    fogColor: '#CCE0D4',
    fogDensity: 0.0155,
    sunColor: '#FFE4AE',
    sunIntensity: 2.35,
    sunDirection: [-0.52, 0.36, -0.77],
    hemiSkyColor: '#9CCFE3',
    hemiGroundColor: '#2B4C38',
    hemiIntensity: 1.0,
    rimColor: '#FFF1CA',
    godrayColor: '#FFF0C2',
    godrayIntensity: 0.65,
    starIntensity: 0,
    moonGlow: 0,
    fireflyIntensity: 0,
    pollenIntensity: 0.85,
    leafIntensity: 0.45,
    mushroomGlow: 0.12,
    exposure: 1.04,
  },
  afternoon: {
    phase: 'afternoon',
    label: 'Sunlit Canopy',
    isNight: false,
    skyZenith: '#205B94',
    skyMid: '#5DA6CF',
    skyHorizon: '#BBDAD4',
    skyGround: '#7AA88C',
    fogColor: '#98C4BA',
    fogDensity: 0.0115,
    sunColor: '#FFF2CC',
    sunIntensity: 2.65,
    sunDirection: [0.34, 0.62, -0.71],
    hemiSkyColor: '#94CBE8',
    hemiGroundColor: '#244A2C',
    hemiIntensity: 1.04,
    rimColor: '#E9F8CF',
    godrayColor: '#FFF4C8',
    godrayIntensity: 0.52,
    starIntensity: 0,
    moonGlow: 0,
    fireflyIntensity: 0,
    pollenIntensity: 0.8,
    leafIntensity: 0.62,
    mushroomGlow: 0.08,
    exposure: 1.04,
  },
  sunset: {
    phase: 'sunset',
    label: 'Golden Sunset',
    isNight: false,
    skyZenith: '#242954',
    skyMid: '#9B454B',
    skyHorizon: '#F9AD64',
    skyGround: '#8E4E3D',
    fogColor: '#AC604D',
    fogDensity: 0.0135,
    sunColor: '#FFAC5E',
    sunIntensity: 2.45,
    sunDirection: [0.16, 0.14, -0.97],
    hemiSkyColor: '#C9786C',
    hemiGroundColor: '#251E2E',
    hemiIntensity: 0.86,
    rimColor: '#FFCE85',
    godrayColor: '#FFB264',
    godrayIntensity: 0.78,
    starIntensity: 0.18,
    moonGlow: 0,
    fireflyIntensity: 0.52,
    pollenIntensity: 0.35,
    leafIntensity: 0.8,
    mushroomGlow: 0.32,
    exposure: 1.02,
  },
  night: {
    phase: 'night',
    label: 'Starry Firefly Night',
    isNight: true,
    skyZenith: '#050C1B',
    skyMid: '#0B1E35',
    skyHorizon: '#163848',
    skyGround: '#0A1E24',
    fogColor: '#0F2733',
    fogDensity: 0.0165,
    sunColor: '#8ECAE6',
    sunIntensity: 1.05,
    sunDirection: [-0.15, 0.42, -0.89],
    hemiSkyColor: '#275470',
    hemiGroundColor: '#0B1B1D',
    hemiIntensity: 0.68,
    rimColor: '#5EEAD4',
    godrayColor: '#7AC4DC',
    godrayIntensity: 0.1,
    starIntensity: 1.0,
    moonGlow: 1.0,
    fireflyIntensity: 1.0,
    pollenIntensity: 0.03,
    leafIntensity: 0.1,
    mushroomGlow: 1.0,
    exposure: 1.0,
  },
};

export function resolveMoodPhaseForHour(hour: number): TimePhase {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5.5 && h < 11) return 'morning';
  if (h >= 11 && h < 16.75) return 'afternoon';
  if (h >= 16.75 && h < 20) return 'sunset';
  return 'night';
}

export function getMoodPalette(phase: TimePhase): ForestMoodPalette {
  return MOOD_PRESETS[phase];
}

export function resolveMoodHour(override: TimeOverride, now: Date = new Date()): number {
  switch (override) {
    case 'morning':
      return 8.2;
    case 'afternoon':
      return 14.0;
    case 'sunset':
      return 18.4;
    case 'night':
      return 22.8;
    case 'auto':
    default:
      return now.getHours() + now.getMinutes() / 60;
  }
}

export function interpolateMoodPalette(hour: number): ForestMoodPalette {
  const h = ((hour % 24) + 24) % 24;
  const phase = resolveMoodPhaseForHour(h);

  let from = MOOD_PRESETS.night;
  let to = MOOD_PRESETS.morning;
  let t = 0;

  if (h >= 5 && h < 8.5) {
    from = MOOD_PRESETS.night;
    to = MOOD_PRESETS.morning;
    t = (h - 5) / 3.5;
  } else if (h >= 8.5 && h < 13) {
    from = MOOD_PRESETS.morning;
    to = MOOD_PRESETS.afternoon;
    t = (h - 8.5) / 4.5;
  } else if (h >= 13 && h < 16.5) {
    from = MOOD_PRESETS.afternoon;
    to = MOOD_PRESETS.afternoon;
    t = 0;
  } else if (h >= 16.5 && h < 18.6) {
    from = MOOD_PRESETS.afternoon;
    to = MOOD_PRESETS.sunset;
    t = (h - 16.5) / 2.1;
  } else if (h >= 18.6 && h < 20.6) {
    from = MOOD_PRESETS.sunset;
    to = MOOD_PRESETS.night;
    t = (h - 18.6) / 2.0;
  } else {
    from = MOOD_PRESETS.night;
    to = MOOD_PRESETS.night;
    t = 0;
  }

  const e = t * t * (3 - 2 * t);
  return {
    phase,
    label: MOOD_PRESETS[phase].label,
    isNight: phase === 'night',
    skyZenith: lerpHexColor(from.skyZenith, to.skyZenith, e),
    skyMid: lerpHexColor(from.skyMid, to.skyMid, e),
    skyHorizon: lerpHexColor(from.skyHorizon, to.skyHorizon, e),
    skyGround: lerpHexColor(from.skyGround, to.skyGround, e),
    fogColor: lerpHexColor(from.fogColor, to.fogColor, e),
    fogDensity: lerpNum(from.fogDensity, to.fogDensity, e),
    sunColor: lerpHexColor(from.sunColor, to.sunColor, e),
    sunIntensity: lerpNum(from.sunIntensity, to.sunIntensity, e),
    sunDirection: [
      lerpNum(from.sunDirection[0], to.sunDirection[0], e),
      lerpNum(from.sunDirection[1], to.sunDirection[1], e),
      lerpNum(from.sunDirection[2], to.sunDirection[2], e),
    ],
    hemiSkyColor: lerpHexColor(from.hemiSkyColor, to.hemiSkyColor, e),
    hemiGroundColor: lerpHexColor(from.hemiGroundColor, to.hemiGroundColor, e),
    hemiIntensity: lerpNum(from.hemiIntensity, to.hemiIntensity, e),
    rimColor: lerpHexColor(from.rimColor, to.rimColor, e),
    godrayColor: lerpHexColor(from.godrayColor, to.godrayColor, e),
    godrayIntensity: lerpNum(from.godrayIntensity, to.godrayIntensity, e),
    starIntensity: lerpNum(from.starIntensity, to.starIntensity, e),
    moonGlow: lerpNum(from.moonGlow, to.moonGlow, e),
    fireflyIntensity: lerpNum(from.fireflyIntensity, to.fireflyIntensity, e),
    pollenIntensity: lerpNum(from.pollenIntensity, to.pollenIntensity, e),
    leafIntensity: lerpNum(from.leafIntensity, to.leafIntensity, e),
    mushroomGlow: lerpNum(from.mushroomGlow, to.mushroomGlow, e),
    exposure: lerpNum(from.exposure, to.exposure, e),
  };
}
