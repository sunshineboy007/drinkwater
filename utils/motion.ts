export const intensities = ['off', 'soft', 'natural'] as const;
export type Intensity = (typeof intensities)[number];
export type Mode = Intensity | 'eco';
export function effectiveMotion(choice: Intensity, reduced: boolean, savePower: boolean): Mode {
  if (reduced || choice === 'off') return 'off';
  return savePower ? 'eco' : choice;
}

export function fps(mode: Mode, interacting: boolean, idleSeconds: number) {
  if (mode === 'off') return 0;
  if (mode === 'eco') return interacting ? 20 : 0;
  if (interacting) return 30;
  if (idleSeconds > 20) return mode === 'soft' ? 5 : 8;
  return mode === 'soft' ? 9 : 30;
}

// All positions are in the coordinate system of the original 360dp-wide phone preview.
export function sceneCoordinates(frame: { width: number; left: number; top: number }) {
  const scale = frame.width / 376.2;
  const left = frame.left + scale * ((376.2 - 360) / 2);
  return { scale, left, top: frame.top };
}

export function milestone(before: number, after: number, high: number) {
  const step = Math.min(4, Math.floor(after / 25));
  return step > high && step * 25 > before ? step : 0;
}

export type Point = { x: number; y: number };
export type Wave = Point & { born: number; strength: number; fast: boolean };
export function pushWave(waves: Wave[], wave: Wave) {
  if (waves.length >= 8) waves.shift();
  waves.push(wave);
}

export function flight(p: number, start: Point, end: Point) {
  // One ballistic arc. The slight lateral bend keeps the bead clear of the counter.
  return {
    x: start.x + (end.x - start.x) * p - 47 * Math.sin(Math.PI * p),
    y: start.y + (end.y - start.y) * p - 4 * Math.max(72, (start.y - end.y) * 0.43) * p * (1 - p),
  };
}

export function leafPath(p: number, seed: number) {
  return {
    x: 79 + seed * 61 + 36 * p + 27 * Math.sin(p * 8) + 7 * Math.sin(p * 17),
    y: 105 + 244 * p - 10 * Math.sin(p * 4 * Math.PI),
  };
}
