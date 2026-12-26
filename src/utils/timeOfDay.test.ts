import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTimePalette, getPhaseForHour, resolveHour } from './timeOfDay';

test('getPhaseForHour maps hours into the four woodland light phases', () => {
  assert.equal(getPhaseForHour(7), 'morning');
  assert.equal(getPhaseForHour(13), 'afternoon');
  assert.equal(getPhaseForHour(18), 'sunset');
  assert.equal(getPhaseForHour(23), 'night');
  assert.equal(getPhaseForHour(2), 'night');
});

test('resolveHour obeys explicit ambiance overrides', () => {
  assert.equal(resolveHour('morning'), 8.5);
  assert.equal(resolveHour('afternoon'), 14.0);
  assert.equal(resolveHour('sunset'), 18.2);
  assert.equal(resolveHour('night'), 22.5);
});

test('computeTimePalette exposes stars and fireflies at night and godrays in daytime', () => {
  const day = computeTimePalette(13);
  assert.equal(day.isNight, false);
  assert.equal(day.starAlpha, 0);
  assert.ok(day.godrayAlpha > 0.15);

  const night = computeTimePalette(23);
  assert.equal(night.isNight, true);
  assert.equal(night.starAlpha, 1);
  assert.equal(night.fireflyAlpha, 1);
  assert.ok(night.godrayAlpha < 0.08);
});
