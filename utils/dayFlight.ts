import type { Mode } from './motion';
import { followVisit } from './foxVisit';

export const dayPerches = [
  [346, 678],
  [93, 620],
  [389, 886],
  [464, 465],
  [172, 783],
  [529, 324],
  [663, 453],
  [348, 424],
  [730, 865],
] as const;
const smooth = (v: number) => {
  const x = Math.min(1, Math.max(0, v));
  return x * x * (3 - 2 * x);
};
const { sin, cos } = Math;
export type Flight = {
  x: number;
  y: number;
  roll: number;
  beat: number;
  bank: number;
  attention: number;
};

// The butterfly hovers over the same rock between excursions. Beat phase is
// integrated so changes in power and flight speed never jump between wing angles.
export function createDayFlight(mode: Mode, random = Math.random) {
  const ambient = mode === 'natural' || mode === 'soft',
    soft = mode !== 'natural';
  let next = 1.15 + random() * 1.8,
    visit = -100,
    startled = -100;
  let last = 0,
    phase = 0.6,
    drift = 0,
    spread = 1;
  let current: Flight = { x: 439, y: 640, roll: 32, beat: 0.5, bank: 0, attention: 0 };
  function tick(t: number, visitTime?: number) {
    if (ambient && t >= next) {
      visit = t;
      spread = 0.82 + 0.18 * random();
      next = t + 16 + random() * 20;
    }
    const v = t - visit,
      s = t - startled;
    if (!ambient && (s < 0 || s > 2.5)) {
      current.x = 439;
      current.y = 640;
      return;
    }
    // Drift close to the muzzle, climb, turn out towards the falls and glide back.
    const near = smooth(v / 0.9) * (1 - smooth((v - 1.17) / 1.12));
    const lift = smooth((v - 1.18) / 1.14) * (1 - smooth((v - 2.46) / 1.68));
    const away = smooth((v - 1.57) / 1.42) * (1 - smooth((v - 3.12) / 1.67));
    const flee = smooth(s / 0.61) * (1 - smooth((s - 0.77) / 1.63));
    const dt = Math.max(0, Math.min(0.24, t - last));
    last = t;
    const energy = Math.max(near, lift, away, flee);
    phase += dt * (soft ? 5.7 : 8.3) * (1 + 0.32 * sin(t * 1.73) + energy * 0.84);
    drift += dt * (soft ? 0.67 : 1);
    const flutter = sin(phase + 0.18 * sin(phase));
    const swing = (soft ? 0.72 : 1) * spread;
    const attention = smooth(v / 0.65) * (1 - smooth((v - 2.6) / 1.12)) * (1 - flee);
    const x =
      (ambient ? 433 + 12 * sin(drift * 1.36) + 7 * sin(drift * 0.77) : 439) +
      swing * (17 * near - 68 * away - 79 * flee);
    const y =
      (ambient ? 637 + 7 * cos(drift * 1.59) + 6 * sin(drift * 0.89) : 640) +
      1.7 * flutter +
      swing * (22 * near - 67 * lift - 39 * flee);
    current = {
      x: Math.min(454, x),
      y,
      roll: 31 + 6 * sin(drift * 1.8) + 11 * near - 24 * lift - 18 * flee,
      beat: flutter,
      bank: 0.22 * sin(drift * 1.43) + 0.42 * away,
      attention,
    };
    if (visitTime !== undefined) {
      current = followVisit(visitTime, current, flee);
    }
    return current;
  }
  function tap(t: number, x: number, y: number) {
    if (mode === 'off' || Math.hypot(x - current.x, y - current.y + 12) > 44) return false;
    if (t - startled > 2.5) {
      startled = t;
      next = Math.max(next, t + 6);
    }
    return true;
  }
  return { tick, tap, active: (t: number) => t - visit < 4.85 || t - startled < 2.55 };
}
