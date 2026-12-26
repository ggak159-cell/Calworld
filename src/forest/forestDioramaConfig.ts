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
export const FOREST_CAMERA_BASE_POS: [number, number, number] = [0, 3.1, 17.6];
export const FOREST_CAMERA_BASE_LOOK: [number, number, number] = [0, 2.2, -4.5];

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
 * Pulls the diorama camera subtly back & slightly higher on portrait viewports so the
 * foreground footpath, fox companion, and layered mountain skyline frame cleanly.
 */
export function getForestCameraPosition(aspect: number): [number, number, number] {
  if (aspect < 0.55) return [0, 3.45, 19.6];
  if (aspect < 0.8) return [0, 3.3, 18.6];
  return FOREST_CAMERA_BASE_POS;
}

/**
 * Clamps the fox companion's horizontal trail coordinate according to viewport aspect
 * so its full silhouette and plush tail never clip off narrow mobile or tablet screens.
 */
export function clampFoxXForAspect(x: number, aspect: number): number {
  const maxSpan = aspect < 0.55 ? 1.05 : aspect < 0.85 ? 2.1 : 4.5;
  return Math.max(-maxSpan, Math.min(maxSpan, x));
}

/**
 * Deterministic rolling forest terrain height field.
 * Cradles the central foreground clearing gently for the footpath and fox,
 * while flanking woodland hillocks and back slopes roll organically into the ridge vista.
 */
export function groundHeightAt(x: number, z: number): number {
  // Subtle clearing depression near foreground center (x in [-6.5, 6.5], z in [1.2, 8.2])
  const clearingMask =
    Math.exp(-(x * x) / 50) * Math.exp(-((z - 4.6) * (z - 4.6)) / 18);

  // Rolling mossy side banks flanking left & right
  const bankRise = Math.max(0, Math.abs(x) - 5.0) * 0.145;

  // Back slope rolls upward gently into layered evergreen ridges
  const backRise = z < -3.5 ? Math.min(5.2, (-3.5 - z) * 0.13) : 0;

  // Sculpted painterly meadow undulations
  const undulation =
    Math.sin(x * 0.25 + 0.35) * Math.cos(z * 0.22 - 0.3) * 0.28 +
    Math.sin(x * 0.58 - z * 0.42) * 0.085;

  const base = -0.82 + bankRise + backRise + undulation * (1 - clearingMask * 0.72);
  return base - clearingMask * 0.18;
}

/**
 * Foreground mossy footpath Z coordinate along X so the fox follows a graceful S-curve trail.
 */
export function footpathZAt(x: number): number {
  return 4.85 + Math.sin(x * 0.24 + 0.2) * 0.46;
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
    camOffsetX: Math.max(-0.85, Math.min(0.85, cx * 0.78)),
    camOffsetY: Math.max(-0.28, Math.min(0.32, -cy * 0.28)),
    lookOffsetX: Math.max(-0.48, Math.min(0.48, cx * 0.38)),
    lookOffsetY: Math.max(-0.18, Math.min(0.22, -cy * 0.15)),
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
    skyZenith: '#387696',
    skyMid: '#84BECC',
    skyHorizon: '#F9DFB8',
    skyGround: '#A2C2AC',
    fogColor: '#D6E2D0',
    fogDensity: 0.0145,
    sunColor: '#FFE5AE',
    sunIntensity: 2.25,
    sunDirection: [-0.46, 0.32, -0.83],
    hemiSkyColor: '#9CD1E2',
    hemiGroundColor: '#2B4B36',
    hemiIntensity: 1.0,
    rimColor: '#FFF0C2',
    godrayColor: '#FFF1C6',
    godrayIntensity: 0.62,
    starIntensity: 0,
    moonGlow: 0,
    fireflyIntensity: 0,
    pollenIntensity: 0.78,
    leafIntensity: 0.4,
    mushroomGlow: 0.08,
    exposure: 1.03,
  },
  afternoon: {
    phase: 'afternoon',
    label: 'Sunlit Canopy',
    isNight: false,
    skyZenith: '#1E588F',
    skyMid: '#58A2CB',
    skyHorizon: '#CFE4D7',
    skyGround: '#7AA88C',
    fogColor: '#A9CEC2',
    fogDensity: 0.011,
    sunColor: '#FFF2CC',
    sunIntensity: 2.55,
    sunDirection: [0.34, 0.6, -0.72],
    hemiSkyColor: '#92CAE8',
    hemiGroundColor: '#23492D',
    hemiIntensity: 1.02,
    rimColor: '#E9F8CF',
    godrayColor: '#FFF5CE',
    godrayIntensity: 0.54,
    starIntensity: 0,
    moonGlow: 0,
    fireflyIntensity: 0,
    pollenIntensity: 0.75,
    leafIntensity: 0.56,
    mushroomGlow: 0.05,
    exposure: 1.03,
  },
  sunset: {
    phase: 'sunset',
    label: 'Golden Sunset',
    isNight: false,
    skyZenith: '#252452',
    skyMid: '#A64656',
    skyHorizon: '#FCA75C',
    skyGround: '#8D493D',
    fogColor: '#BA6553',
    fogDensity: 0.0138,
    sunColor: '#FFA657',
    sunIntensity: 2.35,
    sunDirection: [0.14, 0.16, -0.97],
    hemiSkyColor: '#D67C74',
    hemiGroundColor: '#281C2E',
    hemiIntensity: 0.85,
    rimColor: '#FFCE88',
    godrayColor: '#FFB366',
    godrayIntensity: 0.72,
    starIntensity: 0.2,
    moonGlow: 0,
    fireflyIntensity: 0.48,
    pollenIntensity: 0.3,
    leafIntensity: 0.72,
    mushroomGlow: 0.24,
    exposure: 1.02,
  },
  night: {
    phase: 'night',
    label: 'Starry Firefly Night',
    isNight: true,
    skyZenith: '#050B1C',
    skyMid: '#0A1D36',
    skyHorizon: '#163B4D',
    skyGround: '#091B22',
    fogColor: '#102A37',
    fogDensity: 0.0155,
    sunColor: '#8ECAE6',
    sunIntensity: 1.02,
    sunDirection: [-0.15, 0.42, -0.89],
    hemiSkyColor: '#2B5B78',
    hemiGroundColor: '#0A1A1D',
    hemiIntensity: 0.66,
    rimColor: '#5EEAD4',
    godrayColor: '#7AC4DC',
    godrayIntensity: 0.08,
    starIntensity: 1.0,
    moonGlow: 1.0,
    fireflyIntensity: 0.95,
    pollenIntensity: 0.02,
    leafIntensity: 0.08,
    mushroomGlow: 0.95,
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
