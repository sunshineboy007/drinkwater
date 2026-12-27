import type { Point } from './motion';

export interface FishInput {
  waves: (Point & { born: number; fast: boolean; strength: number })[];
  drinks: (Point & { born: number })[];
  finger: Point & { held: boolean; start: number };
}
export const stones = [
  [129, 393, 26, 8],
  [185, 420, 30, 11],
  [288, 433, 24, 8],
  [89, 405, 15, 6],
];
export const links = 15;
const { sin, cos, atan2, hypot, min, max } = Math;
const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
const angle = (v: number) => atan2(sin(v), cos(v));
export function fishCount(stage: number, night: boolean, soft: boolean) {
  return min(soft ? 2 : night ? 3 : 5, 2 + clamp(stage, 0, 3));
}

// Same 360-unit artwork coordinates as the water mask. Integration is
// time-based so idle throttling doesn't change the radius of a turn.
export function createShoal(stage: number, night: boolean, soft: boolean) {
  const pace = (soft ? 0.72 : 1) * (night ? 0.79 : 1);
  const school = Array.from({ length: fishCount(stage, night, soft) }, (_, i) => {
    const x = [140, 190, 249, 107, 273][i],
      y = [451, 379, 466, 367, 409][i];
    const heading = i === 2 || i === 4 ? Math.PI - 0.2 : -0.2;
    const length = [46, 34, 37, 29, 30][i];
    return {
      x,
      y,
      heading,
      length,
      speed: 22,
      phase: i * 1.7,
      depth: 0.6,
      spine: Array.from({ length: links + 1 }, (_, j) => ({
        x: x - (cos(heading) * j * length) / links,
        y: y - ((sin(heading) * j * length) / links) * 0.7,
      })),
    };
  });
  let last: number | undefined;
  let drop: FishInput['drinks'][number] | undefined;
  function advance(t: number, dt: number, state: FishInput) {
    for (const [i, f] of school.entries()) {
      const u = t * pace,
        mood = i * 1.8;
      // Follow a loose, slowly circulating school. An idle fish still steers.
      let tx = 176 + sin(u * 0.32 + mood * 0.49) * 87 + cos(u * 0.77 + i) * 16;
      let ty = 429 + cos(u * 0.43 + mood) * 44 + sin(u * 0.77) * 19;
      const { finger } = state;
      if (finger.held && t - finger.start > 0.6) {
        tx = finger.x + cos(mood) * 22;
        ty = finger.y + sin(mood) * 15;
      }
      let flee = 0;
      function startle(point: Point, age: number, reach: number) {
        if (age < 0 || age > 1.24) return;
        const dx = f.x - point.x,
          dy = f.y - point.y;
        const dist = hypot(dx, dy);
        const power = clamp((reach - dist) / 45, 0, 1) * clamp((1.24 - age) * 1.6, 0, 1);
        if (power <= flee) return;
        flee = power;
        tx += (f.x + (dx * 78) / max(4, dist) - tx) * power;
        ty += (f.y + (dy * 70) / max(4, dist) - ty) * power;
      }

      if (drop) {
        const age = t - drop.born - 0.65;
        if (age >= 1.24 && age < 2.8) {
          tx = drop.x + cos(mood) * 23;
          ty = drop.y + sin(mood) * 24;
        }
        startle(drop, age, 116);
      }
      for (let k = state.waves.length - 1; k >= 0; k--) {
        const wave = state.waves[k];
        if (t - wave.born > 1.24) break;
        // Long-press rings, slow movements and floating leaves are gentle.
        if (wave.strength < 0.55) continue;
        startle(wave, t - wave.born, wave.fast ? 112 : 84);
      }
      for (const other of school) {
        if (other === f) continue;
        const dx = f.x - other.x,
          dy = f.y - other.y,
          d = hypot(dx, dy);
        if (d < 29) {
          tx += dx * (29 - d) * 0.25;
          ty += dy * (29 - d) * 0.25;
        }
      }
      tx = clamp(tx, 85, 278);
      ty = clamp(ty, tx > 200 ? 394 : 345, 498);
      // A fish may pass behind a rock but should not settle out of sight.
      for (const [x, y, rx, ry] of stones) {
        const r = ((tx - x) / (rx + 9)) ** 2 + ((ty - y) / (ry + 9)) ** 2;
        if (r < 1) ty = y + (f.y < y ? -1 : 1) * (ry + 12);
      }
      const dx = tx - f.x,
        dy = (ty - f.y) / 0.7;
      const turn = angle(atan2(dy, dx) - f.heading);
      f.heading += clamp(turn, -dt * (3.2 + flee * 6), dt * (3.2 + flee * 6));
      const normal = min(38, 7 + hypot(dx, dy) * 0.64) * (1 - 0.62 * max(0, -cos(turn)));
      const speed = (normal + flee * 66) * pace;
      f.speed += (speed - f.speed) * (1 - Math.exp(-dt * (flee > 0 ? 8 : 3)));
      f.x = clamp(f.x + dt * cos(f.heading) * f.speed, 66, 303);
      f.y = clamp(f.y + dt * sin(f.heading) * f.speed * 0.7, 336, 518);
      f.depth = 0.54 + 0.36 * sin(u * 0.87 + mood) - flee * 0.13;
      f.phase += dt * (3.25 * pace + f.speed * 0.127);
      const spine = f.spine;
      spine[0].x = f.x;
      spine[0].y = f.y;
      let a = f.heading;
      for (let j = 1; j <= links; j++) {
        const prev = spine[j - 1],
          p = spine[j];
        const target = atan2((prev.y - p.y) / 0.7, prev.x - p.x);
        a += clamp(angle(target - a), -0.16, 0.16) * min(1, j / 4);
        const gap = (f.length * (0.89 + 0.15 * f.depth)) / links;
        p.x = prev.x - cos(a) * gap;
        p.y = prev.y - sin(a) * gap * 0.7;
      }
    }
  }
  return (t: number, input: FishInput) => {
    if (input.drinks.length) drop = input.drinks[input.drinks.length - 1];
    if (drop && t - drop.born > 3.45) drop = undefined;
    let dt = last === undefined ? 0 : clamp(t - last, 0, 0.24);
    last = t;
    while (dt > 0) {
      const step = min(dt, 1 / 30);
      advance(t - dt + step, step, input);
      dt -= step;
    }
    return school;
  };
}
