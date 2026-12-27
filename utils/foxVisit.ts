import type { Mode } from './motion';
import type { Flight } from './dayFlight';

// Holds in 30 Hz ticks from the approved takes, including the pauses before
// looking up and the slower return. Sample elapsed time, never count callbacks.
const day = [45, 5, 3, 3, 3, 12, 5, 3, 2, 7, 4, 33, 6, 5, 3, 3, 7, 5, 3, 3, 4, 7, 34];
const night = [42, 4, 8, 3, 2, 2, 2, 2, 3, 4, 5, 38, 7, 4, 4, 3, 3, 3, 3, 3, 5, 5, 37];
const length = (holds: number[]) => holds.reduce((a, b) => a + b, 0) / 30;
const dayLength = length(day),
  nightLength = length(night);
const curve = (t: number, start: number, duration: number) =>
  0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, (t - start) / duration)));

export function visitFrame(dark: boolean, t: number) {
  if (t < 0) return 0;
  const holds = dark ? night : day;
  let at = 0;
  for (let i = 0; i < holds.length; i++) {
    at += holds[i];
    if (t * 30 < at) return Math.min(i, 22 - i);
  }
  return 0;
}

export function createVisit(dark: boolean, mode: Mode, random = Math.random) {
  const duration = dark ? nightLength : dayLength;
  const enabled = mode === 'natural' || mode === 'soft';
  const speed = mode === 'soft' ? 0.82 : 1;
  let next = enabled ? 0.45 : Infinity,
    start = -Infinity;
  function begin(t: number) {
    start = t;
    next = t + duration / speed + ((dark ? 90 : 48) * (1 + random())) / speed;
  }
  return {
    tick(t: number, busy: boolean) {
      if (t >= next && !busy) begin(t);
      const elapsed = (t - start) * speed;
      return elapsed >= 0 && elapsed < duration ? elapsed : undefined;
    },
    // A deliberate tap in the immersive view can invite the visitor again.
    invite(t: number) {
      if (enabled && t - start > duration / speed + 1.5) begin(t);
    },
  };
}

export function firefly(t: number) {
  const c = (a: number, d: number) => curve(t, a, d);
  const x =
    -15 +
    154 * c(0, 1.55) -
    25 * c(1.65, 0.62) +
    24 * c(2.3, 1.02) -
    174 * c(3.99, 2.04) +
    5 * Math.sin(7 * t);
  const y =
    172 -
    23 * c(0.2, 1.25) -
    90 * c(1.88, 1.1) +
    84 * c(4.04, 0.98) +
    8 * Math.sin(5.2 * t) -
    3 * Math.cos(10 * t);
  return {
    x: 343 + x * 1.2,
    y: 525 + y * 1.2,
    alpha: c(0, 0.8) * (1 - c(5.32, 0.72)) * (0.86 + 0.12 * Math.sin(7 * t)),
  };
}

// Join the existing hover at either end so the scene never has two yellow butterflies.
export function followVisit(t: number, hover: Flight, flee = 0): Flight {
  const c = (a: number, d: number) => curve(t, a, d);
  const blend = c(0, 1.15) * (1 - c(5.41, 1.36));
  const x =
    433 -
    151 * c(0, 0.72) +
    165 * c(0.72, 0.88) -
    48 * c(1.55, 0.45) +
    31 * c(2, 0.43) -
    80 * c(2.43, 0.82) +
    38 * c(3.04, 0.97) -
    77 * c(4, 0.63) +
    76 * c(4.65, 0.69) -
    120 * c(5.37, 0.86) +
    7 * Math.sin(10 * t);
  const y =
    640 +
    48 * c(0, 0.92) -
    37 * c(1.16, 0.41) -
    99 * c(1.55, 0.47) +
    45 * c(2.36, 0.69) +
    43 * c(3.5, 0.62) -
    87 * c(4.03, 0.77) +
    118 * c(5.06, 0.6) +
    11 * Math.sin(8 * t) +
    4 * Math.sin(18 * t);
  return {
    ...hover,
    x: hover.x + (x - 55 * flee - hover.x) * blend,
    y: hover.y + (y - 30 * flee - hover.y) * blend,
    attention: 0,
  };
}

export function wingFrame(t: number) {
  const phase = 2 * Math.PI * (4.72 * t + 0.35 * Math.sin(4.1 * t) + 0.22 * Math.sin(5.3 * t));
  return Math.floor(1.99 - 1.98 * Math.cos(phase));
}

export function visitOpacity(dark: boolean, t: number) {
  const end = dark ? nightLength : dayLength;
  return curve(t, 1.03, 4 / 30) * (1 - curve(t, end - 0.73, 4 / 30));
}
