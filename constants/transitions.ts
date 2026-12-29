import type { Mode } from '../utils/motion';

// Timings are in ms. These presets never change the scene renderer's frame rate.
const natural = {
  tab: 240,
  lift: 8,
  push: 300,
  pop: 260,
  depth: 0.03,
  dim: 0.08,
  panel: 220,
  dismiss: 165,
  rise: 24,
  shrink: 0.04,
  swap: 180,
  press: 90,
  chart: 330,
  row: 170,
  stagger: 35,
  ink: 360,
  quiet: 350,
  parallax: 0.6,
};
const soft = {
  ...natural,
  tab: 190,
  lift: 3,
  push: 245,
  pop: 205,
  depth: 0.015,
  dim: 0.05,
  panel: 175,
  dismiss: 130,
  rise: 10,
  shrink: 0.02,
  swap: 140,
  chart: 220,
  row: 140,
  stagger: 18,
  ink: 0,
  quiet: 240,
  parallax: 0.25,
};
const off: typeof natural = {
  tab: 0,
  lift: 0,
  push: 0,
  pop: 0,
  depth: 0,
  dim: 0,
  panel: 0,
  dismiss: 0,
  rise: 0,
  shrink: 0,
  swap: 0,
  press: 0,
  chart: 0,
  row: 0,
  stagger: 0,
  ink: 0,
  quiet: 0,
  parallax: 0,
};
const eco = {
  ...off,
  tab: 115,
  push: 120,
  pop: 105,
  panel: 110,
  dismiss: 95,
  swap: 100,
  quiet: 120,
};
export const transitions = { natural, soft, eco, off };
export type Transition = typeof natural;

export function navigationMotion(mode: Mode, active: boolean): Transition {
  return active ? transitions[mode] : off;
}

// Give dates and axis labels separate time on screen, even on a 60 Hz display.
export const chartExitShare = 0.28;
export function chartEntrance(progress: number) {
  'worklet';
  const t = Math.max(0, Math.min(1, (progress - 0.4) / 0.6));
  return 1 - (1 - t) ** 2;
}

// The finger may reverse direction before release. A deliberate leftward flick cancels.
export function backProgress(translation: number, width: number) {
  'worklet';
  return Math.min(1, Math.max(0, translation / Math.max(width, 1)));
}

export function finishBack(progress: number, velocity: number) {
  'worklet';
  return velocity > -480 && (progress >= 0.32 || (progress >= 0.055 && velocity > 720));
}

export function staggerProgress(time: number, row: number, duration: number, delay: number) {
  'worklet';
  if (!duration) return 1;
  const f = Math.min(1, Math.max(0, (time - row * delay) / duration));
  return 1 - (1 - f) ** 3;
}
