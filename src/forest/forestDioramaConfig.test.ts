import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeClampedParallax,
  computeWindGust,
  clampFoxXForAspect,
  footpathZAt,
  getForestCameraFov,
  getForestCameraPosition,
  groundHeightAt,
  interpolateMoodPalette,
  resolveMoodHour,
  resolveMoodPhaseForHour,
} from './forestDioramaConfig';

test('groundHeightAt sits lower in center clearing and rises along flanks and ridges', () => {
  const centerFloor = groundHeightAt(0, 4.8);
  const leftBank = groundHeightAt(-14, 4.8);
  const backRidge = groundHeightAt(0, -18);
  assert.ok(leftBank > centerFloor + 0.8);
  assert.ok(backRidge > centerFloor + 1.4);
});

test('footpathZAt traces a continuous curved trail near foreground z=4.85', () => {
  const z0 = footpathZAt(0);
  const z1 = footpathZAt(4);
  assert.ok(z0 > 4.2 && z0 < 5.5);
  assert.ok(z1 > 4.2 && z1 < 5.5);
});

test('computeClampedParallax bounds extreme inputs safely', () => {
  const clamped = computeClampedParallax(4, -5, 1.5);
  assert.ok(Math.abs(clamped.camOffsetX) <= 0.85);
  assert.ok(clamped.camOffsetY >= -0.28 && clamped.camOffsetY <= 0.32);
});

test('resolveMoodPhaseForHour and interpolateMoodPalette cover all four moods', () => {
  assert.equal(resolveMoodPhaseForHour(resolveMoodHour('morning')), 'morning');
  assert.equal(resolveMoodPhaseForHour(resolveMoodHour('afternoon')), 'afternoon');
  assert.equal(resolveMoodPhaseForHour(resolveMoodHour('sunset')), 'sunset');
  assert.equal(resolveMoodPhaseForHour(resolveMoodHour('night')), 'night');

  const dayPal = interpolateMoodPalette(14);
  const nightPal = interpolateMoodPalette(23);
  assert.equal(dayPal.starIntensity, 0);
  assert.ok(dayPal.godrayIntensity > 0.5);
  assert.equal(nightPal.isNight, true);
  assert.ok(nightPal.fireflyIntensity >= 0.9);
  assert.equal(nightPal.moonGlow, 1);
});

test('computeWindGust stays positive and scales with mode strength', () => {
  const calm = computeWindGust(2.5, 0.45);
  const full = computeWindGust(2.5, 1.0);
  assert.ok(calm > 0);
  assert.ok(full > calm);
});

test('getForestCameraFov widens portrait framing without changing desktop framing', () => {
  assert.equal(getForestCameraFov(0.46), 56);
  assert.equal(getForestCameraFov(0.72), 48);
  assert.equal(getForestCameraFov(1.0), 42);
  assert.equal(getForestCameraFov(1.6), 38);
});

test('getForestCameraPosition and clampFoxXForAspect protect portrait framing', () => {
  const mobilePos = getForestCameraPosition(0.46);
  const desktopPos = getForestCameraPosition(1.6);
  assert.ok(mobilePos[2] > desktopPos[2]);
  assert.ok(Math.abs(clampFoxXForAspect(-2.8, 0.46)) <= 1.05);
  assert.ok(Math.abs(clampFoxXForAspect(-2.8, 1.6)) >= 2.7);
});
