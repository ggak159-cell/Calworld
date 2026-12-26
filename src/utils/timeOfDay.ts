import type { TimeOverride, TimePhase } from '../types/calendar';

export interface TimePalette {
  phase: TimePhase;
  hour: number;
  isNight: boolean;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  hillsTint: number;
  deepForestTint: number;
  midTreesTint: number;
  foregroundTint: number;
  fogColor: number;
  fogAlpha: number;
  godrayAlpha: number;
  godrayColor: number;
  starAlpha: number;
  fireflyAlpha: number;
  leafAlpha: number;
  sporeAlpha: number;
  sunPosition: number; // 0 = low east, 0.5 = zenith, 1 = low west
  moonAlpha: number;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string | number): RGB {
  const value = typeof hex === 'string' ? parseInt(hex.replace('#', ''), 16) : hex;
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  };
}

function rgbToHex({ r, g, b }: RGB): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function rgbToInt({ r, g, b }: RGB): number {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (clamp(r) << 16) | (clamp(g) << 8) | clamp(b);
}

export function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

export function lerpHex(a: string, b: string, t: number): string {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  return rgbToHex({
    r: lerpNumber(ra.r, rb.r, t),
    g: lerpNumber(ra.g, rb.g, t),
    b: lerpNumber(ra.b, rb.b, t),
  });
}

export function lerpColorInt(a: number, b: number, t: number): number {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  return rgbToInt({
    r: lerpNumber(ra.r, rb.r, t),
    g: lerpNumber(ra.g, rb.g, t),
    b: lerpNumber(ra.b, rb.b, t),
  });
}

const KEYFRAMES: Record<TimePhase, Omit<TimePalette, 'phase' | 'hour' | 'isNight' | 'sunPosition'>> = {
  morning: {
    skyTop: '#6BA7C9',
    skyMid: '#B9DDE6',
    skyBottom: '#F7E9C8',
    hillsTint: 0xd8eadf,
    deepForestTint: 0xb7d4c4,
    midTreesTint: 0xe6f2dc,
    foregroundTint: 0xdcebd2,
    fogColor: 0xeff3dc,
    fogAlpha: 0.24,
    godrayAlpha: 0.28,
    godrayColor: 0xfff0b8,
    starAlpha: 0,
    fireflyAlpha: 0,
    leafAlpha: 0.65,
    sporeAlpha: 0.85,
    moonAlpha: 0,
  },
  afternoon: {
    skyTop: '#4A93C2',
    skyMid: '#98CBE0',
    skyBottom: '#E6F2D9',
    hillsTint: 0xc2dfd8,
    deepForestTint: 0xa1cab8,
    midTreesTint: 0xffffff,
    foregroundTint: 0xf4f9eb,
    fogColor: 0xe3f1e5,
    fogAlpha: 0.14,
    godrayAlpha: 0.24,
    godrayColor: 0xfff8d6,
    starAlpha: 0,
    fireflyAlpha: 0,
    leafAlpha: 0.85,
    sporeAlpha: 0.72,
    moonAlpha: 0,
  },
  sunset: {
    skyTop: '#4A4E78',
    skyMid: '#C77A6C',
    skyBottom: '#F6C27C',
    hillsTint: 0xb68a98,
    deepForestTint: 0x916e73,
    midTreesTint: 0xf7cfa4,
    foregroundTint: 0xc99c80,
    fogColor: 0xf0ad78,
    fogAlpha: 0.26,
    godrayAlpha: 0.32,
    godrayColor: 0xffc070,
    starAlpha: 0.14,
    fireflyAlpha: 0.82,
    leafAlpha: 0.9,
    sporeAlpha: 0.45,
    moonAlpha: 0,
  },
  night: {
    skyTop: '#0E1C2D',
    skyMid: '#183044',
    skyBottom: '#23454E',
    hillsTint: 0x456377,
    deepForestTint: 0x2f4d59,
    midTreesTint: 0x436a6e,
    foregroundTint: 0x2a4545,
    fogColor: 0x1e3c47,
    fogAlpha: 0.34,
    godrayAlpha: 0,
    godrayColor: 0x9ad1e8,
    starAlpha: 1,
    fireflyAlpha: 1,
    leafAlpha: 0.12,
    sporeAlpha: 0.18,
    moonAlpha: 1,
  },
};

export function resolveHour(override: TimeOverride, now: Date = new Date()): number {
  switch (override) {
    case 'morning':
      return 8.5;
    case 'afternoon':
      return 14.0;
    case 'sunset':
      return 18.2;
    case 'night':
      return 22.5;
    case 'auto':
    default:
      return now.getHours() + now.getMinutes() / 60;
  }
}

export function getPhaseForHour(hour: number): TimePhase {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5.5 && h < 11) return 'morning';
  if (h >= 11 && h < 16.75) return 'afternoon';
  if (h >= 16.75 && h < 20) return 'sunset';
  return 'night';
}

export function computeTimePalette(hour: number): TimePalette {
  const h = ((hour % 24) + 24) % 24;
  const phase = getPhaseForHour(h);

  let from = KEYFRAMES.night;
  let to = KEYFRAMES.morning;
  let t = 0;

  if (h >= 5 && h < 8.5) {
    from = KEYFRAMES.night;
    to = KEYFRAMES.morning;
    t = (h - 5) / 3.5;
  } else if (h >= 8.5 && h < 13) {
    from = KEYFRAMES.morning;
    to = KEYFRAMES.afternoon;
    t = (h - 8.5) / 4.5;
  } else if (h >= 13 && h < 16.5) {
    from = KEYFRAMES.afternoon;
    to = KEYFRAMES.afternoon;
    t = 0;
  } else if (h >= 16.5 && h < 18.5) {
    from = KEYFRAMES.afternoon;
    to = KEYFRAMES.sunset;
    t = (h - 16.5) / 2;
  } else if (h >= 18.5 && h < 20.5) {
    from = KEYFRAMES.sunset;
    to = KEYFRAMES.night;
    t = (h - 18.5) / 2;
  } else {
    from = KEYFRAMES.night;
    to = KEYFRAMES.night;
    t = 0;
  }

  // Smoothstep easing for more natural transitions
  const e = t * t * (3 - 2 * t);
  const sunPosition = h >= 5.5 && h <= 19.5 ? (h - 5.5) / 14 : 0.9;

  return {
    phase,
    hour: h,
    isNight: phase === 'night',
    skyTop: lerpHex(from.skyTop, to.skyTop, e),
    skyMid: lerpHex(from.skyMid, to.skyMid, e),
    skyBottom: lerpHex(from.skyBottom, to.skyBottom, e),
    hillsTint: lerpColorInt(from.hillsTint, to.hillsTint, e),
    deepForestTint: lerpColorInt(from.deepForestTint, to.deepForestTint, e),
    midTreesTint: lerpColorInt(from.midTreesTint, to.midTreesTint, e),
    foregroundTint: lerpColorInt(from.foregroundTint, to.foregroundTint, e),
    fogColor: lerpColorInt(from.fogColor, to.fogColor, e),
    fogAlpha: lerpNumber(from.fogAlpha, to.fogAlpha, e),
    godrayAlpha: lerpNumber(from.godrayAlpha, to.godrayAlpha, e),
    godrayColor: lerpColorInt(from.godrayColor, to.godrayColor, e),
    starAlpha: lerpNumber(from.starAlpha, to.starAlpha, e),
    fireflyAlpha: lerpNumber(from.fireflyAlpha, to.fireflyAlpha, e),
    leafAlpha: lerpNumber(from.leafAlpha, to.leafAlpha, e),
    sporeAlpha: lerpNumber(from.sporeAlpha, to.sporeAlpha, e),
    sunPosition,
    moonAlpha: lerpNumber(from.moonAlpha, to.moonAlpha, e),
  };
}
