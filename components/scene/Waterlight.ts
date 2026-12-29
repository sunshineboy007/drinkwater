import {
  Skia,
  PaintStyle,
  StrokeCap,
  TileMode,
  ClipOp,
  FillType,
  type SkCanvas,
  type SkPaint,
} from '@shopify/react-native-skia';
import type { Atmosphere } from '../../utils/environment';
import { createRain, rainHit } from './Rain';
import { stones } from '../../utils/shoal';
import { createFish } from './Fish';
import { flight, leafPath, pushWave, type Point, type Wave } from '../../utils/motion';

// Paths traced in the day/night artwork space, not in display pixels. Holes protect
// the foreground stones and the fox's bank when a large wave reaches them.
const shore =
  'M-9 322 Q17 305 86 305 L100 292 L213 291 L248 298 L249 318 Q216 329 207 356 L258 369 L325 375 L366 395 L367 412 Q327 425 313 497 L315 534 L306 570 L327 583 L356 612 L370 680 H-9 V505 L31 478 L67 450 L45 415 L53 384 L11 393 L24 362 L-9 352Z';

const tau = Math.PI * 2;
const { sin, cos } = Math;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const phase = (v: number) => v - Math.floor(v);
const pseudo = (n: number) => phase(sin(71.92 * n + 5.4) * 48271);
const oval = (x: number, y: number, w: number, h: number) =>
  Skia.XYWHRect(x - w, y - h, w * 2, h * 2);

type Pulse = Point & { born: number; startY: number; step: number };
type Touch = Point & { start: number; held: boolean };
export type SceneState = {
  waves: Wave[];
  drinks: Pulse[];
  finger: Touch;
  petAt: number;
  moonAt: number;
  foamAt: number;
  flowersAt: number;
  sky: (Point & { at: number })[];
};

export function newScene(): SceneState {
  return {
    waves: [],
    drinks: [],
    finger: { x: 0, y: 0, start: -20, held: false },
    petAt: -20,
    moonAt: -20,
    foamAt: -20,
    flowersAt: -20,
    sky: [],
  };
}

function ink(color: string, stroke = false) {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  if (stroke) {
    p.setStyle(PaintStyle.Stroke);
    p.setStrokeCap(StrokeCap.Round);
  }
  return p;
}

function halo(color: string) {
  const p = ink('#ffffff');
  p.setShader(
    Skia.Shader.MakeRadialGradient(
      Skia.Point(0, 0),
      1,
      [color, color + '70', color + '18', color + '00'].map((c) => Skia.Color(c)),
      [0, 0.23, 0.62, 1],
      TileMode.Clamp,
    ),
  );
  return p;
}

export function createPainter(
  night: boolean,
  stage: number,
  soft: boolean,
  quiet: { current: boolean },
) {
  const outline = Skia.PathBuilder.MakeFromPath(Skia.Path.MakeFromSVGString(shore)!);
  outline.setFillType(FillType.EvenOdd);
  for (const [x, y, w, h] of stones) outline.addOval(oval(x, y, w, h), false, 0);
  const mask = outline.detach();
  let fish: ReturnType<typeof createFish> | undefined;
  let fishFailed = false;
  const shine = halo(night ? '#88D8FF' : '#FFF6B1'),
    mist = halo('#E5FCFF'),
    gold = halo('#FFE16A'),
    aqua = halo('#55E9FF');
  const white = ink('#F2FFFF'),
    pollen = ink('#FFF7A6'),
    ice = ink('#AEFAFF', true),
    pale = ink('#FFFFFF', true);
  const shadow = ink('#004057', true),
    green = ink('#ABC652'),
    leafGold = ink('#FFD06E'),
    wing = ink('#4FC6FF');
  const leaf = Skia.Path.MakeFromSVGString('M-7 0 Q-2 -6 7 -1 Q1 5 -7 0Z')!;
  const spectrum = ['#FF9887', '#FFE87C', '#89FFCB', '#80CBFF', '#DFC6FF'].map((c) => ink(c, true));
  const seed = Math.random();
  const intensity = soft ? 0.56 : 1;
  const stars = Array.from({ length: 18 }, (_, i) => [
    256 + 102 * pseudo(i),
    12 + 96 * pseudo(i + 22),
  ]);
  const fireflies = Array.from({ length: (soft ? 5 : 10) + stage * 2 + 3 }, (_, i) => {
    const x = 15 + 323 * pseudo(i + seed);
    const y = i % 3 === 0 ? 200 + pseudo(i + 37) * 49 : 248 + 125 * pseudo(i + 71);
    return { x, y: y > 247 && x > 208 ? y - 126 : y, speed: 0.38 + pseudo(i + 8) * 0.57 };
  });
  let c: SkCanvas;
  let lastTime = 0;
  let nextLeaf = 5 + seed * 6,
    leafSeed = seed;
  let meteor = 38 + 60 * seed;
  let butterflyAt = 10 + 6 * seed;
  let lastLanded = -1;
  let attract = 0,
    followX = 0,
    followY = 0;
  function glow(p: SkPaint, x: number, y: number, w: number, h: number, alpha: number, angle = 0) {
    if (alpha <= 0.002 || w <= 0 || h <= 0) return;
    c.save();
    c.translate(x, y);
    if (angle) c.rotate(angle, 0, 0);
    c.scale(w, h);
    p.setAlphaf(clamp(alpha));
    c.drawCircle(0, 0, 1, p);
    c.restore();
  }
  function dot(p: SkPaint, x: number, y: number, r: number, a: number) {
    if (a < 0.005 || r <= 0) return;
    p.setAlphaf(clamp(a));
    c.drawCircle(x, y, r, p);
  }
  function arc(
    p: SkPaint,
    x: number,
    y: number,
    w: number,
    h: number,
    line: number,
    a: number,
    angle: number,
    sweep: number,
  ) {
    if (a < 0.004 || w <= 0) return;
    p.setAlphaf(clamp(a));
    p.setStrokeWidth(line);
    c.drawArc(oval(x, y, w, h), angle, sweep, false, p);
  }

  function wave(x: number, y: number, age: number, strength: number, fast = false) {
    const depth = clamp((y - 288) / 230);
    for (let j = 0; j < (strength < 0.65 ? 2 : 3); j++) {
      const p = (age - j * 0.13) / 1.38;
      if (p <= 0 || p >= 1) continue;
      const a = intensity * (1 - p) ** 1.8 * (1 - j * 0.19) * strength * clamp(p * 10);
      const w = 2 + (46 + 53 * depth) * strength * (1 - (1 - p) ** 2);
      const h = w * (0.15 + 0.18 * depth);
      arc(shadow, x, y + 0.9, w, h, 1.4, 0.29 * a, 0, 359.9);
      arc(ice, x, y, w, h, 1.8, 0.24 * a, 0, 359.9);
      for (let k = 0; k < 4; k++)
        arc(
          k % 2 ? ice : pale,
          x,
          y,
          w,
          h,
          0.78,
          a * (k % 2 ? 0.81 : 0.56),
          k * 90 + sin(y + j + k) * 17 + age * 11,
          54 + 12 * sin(x + k),
        );
      glow(mist, x + w * 0.42, y + h * 0.9, w * 0.42, 1.7, a * 0.56);
    }
    if (age < 0.45 && age >= 0 && (strength > 0.8 || fast)) {
      const p = age / 0.45;
      for (let j = 0; j < 7; j++) {
        const r = 1.1 * (1 - p);
        dot(
          white,
          x + cos(j * 2.4) * 19 * p,
          y + sin(j * 2.4) * 4 * p - 4 * p * (1 - p) * (4 + j * 1.4),
          r,
          0.82 * (1 - p),
        );
      }
    }
  }

  function leafFall(age: number, n: number, pink = false) {
    const p = clamp(age / 5.2);
    const { x, y } = leafPath(p, n);
    const elapsed = age - 5.2;
    c.save();
    c.translate(x + Math.max(0, elapsed) * 4, y);
    c.rotate(p < 1 ? 25 * sin(p * 13) + 20 * cos(p * 21) : 12, 0, 0);
    c.scale(0.86, p < 1 ? 0.72 * cos(p * 15) : 0.29);
    const paint = pink ? leafGold : green;
    paint.setAlphaf(0.93 * clamp(age * 2) * clamp(1 - elapsed / 2.4));
    c.drawPath(leaf, paint);
    pale.setStrokeWidth(0.38);
    pale.setAlphaf(0.7 * clamp(age * 2) * clamp(1 - elapsed / 2.4));
    c.drawLine(-6, 0, 4, -0.5, pale);
    c.restore();
  }
  function butterfly(p: number, startX: number, startY: number) {
    if (p < 0 || p >= 1) return;
    const x = startX + (196 - startX) * p + sin(p * 10) * 25;
    const y = startY - (startY - 198) * p - 26 * sin(p * 6) - 6 * sin(p * 34);
    const a = clamp(Math.min(p, 1 - p) * 9);
    c.save();
    c.translate(x, y);
    c.rotate(sin(p * 12) * 26, 0, 0);
    const flap = 0.18 + 0.82 * Math.abs(sin(p * 61));
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side * flap, 1);
      c.rotate(-32, 0, 0);
      wing.setAlphaf(a);
      c.drawOval(oval(3.6, -1.8, 3.8, 2.34), wing);
      dot(white, 5, -2.5, 1, a * 0.88);
      dot(wing, 1.6, 1.4, 1.85, a * 0.8);
      c.restore();
    }
    c.restore();
  }
  function fallingStar(p: number) {
    if (p < 0 || p >= 1) return;
    const x = 366 - 134 * p,
      y = 22 + 92 * p;
    for (let j = 0; j < 20; j++) {
      glow(mist, x + j * 1.72, y - j * 1.18, 3, 1.1, sin(p * Math.PI) * (1 - j / 20) * 0.77, -34);
    }
    dot(white, x, y, 1.35, sin(p * Math.PI));
  }

  let curtain: ReturnType<typeof createRain> | undefined;
  function draw(
    canvas: SkCanvas,
    t: number,
    state: SceneState,
    ambient: boolean,
    nearEar?: (t: number, left: boolean) => void,
    air?: Atmosphere,
  ) {
    c = canvas;
    const dt = Math.min(0.16, Math.max(0, t - lastTime));
    lastTime = t;
    const finger = state.finger;
    const a = finger.held ? clamp((t - finger.start) * 2.4) : 0;
    attract += (a - attract) * (1 - Math.exp(-dt * (a ? 3 : 1.65)));
    if (attract < 0.03) {
      followX = finger.x;
      followY = finger.y;
    }
    followX += (finger.x - followX) * (1 - Math.exp(-dt * 5));
    followY += (finger.y - followY) * (1 - Math.exp(-dt * 5));
    const pet = state.petAt,
      petGlow = clamp(1 - (t - pet) / 2);
    const moon = clamp(1 - (t - state.moonAt) / 2.4);
    const foam = clamp(1 - (t - state.foamAt) / 1.6);
    const cloud = air?.cloud ?? 0,
      rain = air?.rain ?? 0;
    const wet = rain > 0.08;
    const intensityNow = ambient ? intensity * (1 - cloud * 0.74) : 0;
    if (ambient && cloud > 0.15) {
      glow(mist, 165 + Math.sin(t * 0.12) * 14, 201, 134, 18, cloud * 0.28);
      glow(mist, 112 + Math.sin(t * 0.2) * 11, 287, 105, 12, cloud * 0.39);
    }
    const celebration = state.drinks.find((d) => d.step > 0 && t - d.born < 3.4);
    const step = celebration?.step ?? 0;
    const u = celebration ? t - celebration.born - 0.65 : -1;
    const flash = u > 0 ? sin(clamp(u / 2.55) * Math.PI) : 0;

    if (!night && ambient) {
      const sun = 0.11 + 0.045 * sin(t * 0.61) + 0.025 * sin(t * 0.35);
      for (let i = 0; i < 3; i++)
        glow(
          shine,
          70 + 32 * i + sin(0.32 * t) * 5,
          180,
          205,
          18 + 7 * i,
          sun * intensity * (1 - cloud) ** 2,
          59 + i * 3,
        );
      if (t > nextLeaf + 7.8) {
        nextLeaf = t + 12 + Math.random() * 16;
        leafSeed = Math.random();
      }
      if (t > nextLeaf && t >= nextLeaf + 5.2 && lastLanded !== nextLeaf) {
        lastLanded = nextLeaf;
        pushWave(state.waves, {
          ...leafPath(1, leafSeed),
          born: nextLeaf + 5.2,
          strength: 0.53,
          fast: false,
        });
      }
    }
    // Match the glints to the warm sun shaft / cool moon path, with shorter
    // ripples in the distance. Clip all surface reflections to open water.
    c.save();
    c.clipPath(mask, ClipOp.Intersect, true);
    if (ambient && !fishFailed) {
      const save = c.save();
      try {
        fish ??= createFish(night, stage, soft);
        const { finger } = state;
        const hit = rainHit(t);
        const react =
          wet && t - hit.born < 1.2 && !finger.held && !state.drinks.length && !state.waves.length;
        fish(
          c,
          t,
          finger.held && !mask.contains(finger.x, finger.y)
            ? { ...state, finger: { ...finger, held: false } }
            : react
              ? { ...state, waves: [hit] }
              : state,
        );
      } catch (error) {
        fishFailed = true;
        console.warn('游鱼绘制暂停', error);
      } finally {
        c.restoreToCount(save);
      }
    }
    if (wet && ambient) {
      const hit = rainHit(t);
      for (let i = 0; i < (soft ? 9 : 19); i++) {
        const elapsed = t * (0.68 + 0.48 * pseudo(i + 0.13)) + pseudo(i + 81);
        const p = i === 0 ? (t - hit.born) / 1.2 : phase(elapsed);
        if (p >= 1) continue;
        const key = i + Math.floor(elapsed) * 0.237;
        const x = i === 0 ? hit.x : 27 + 290 * pseudo(key + 15),
          y = i === 0 ? hit.y : 302 + 211 * pseudo(key + 27);
        const r =
          (1 + Math.sqrt(p) * (i === 0 ? 16 : 6 + 6 * pseudo(i + 0.33))) * (0.78 + (y - 300) / 460);
        const power = rain * (1 - p) ** 1.45;
        arc(ice, x, y, r, 0.23 * r, 0.78, power * 0.82, 15, 148);
        arc(ice, x, y, r, 0.23 * r, 0.62, power * 0.63, 185, 159);
        if (p < 0.24) glow(mist, x, y - 1, 2, 2, power * (1 - p / 0.24));
      }
    }
    if (ambient || moon || flash) {
      for (let i = 0; i < (soft ? 17 : 32); i++) {
        const y = 294 + phase(i * 0.618) * 165 + 1.4 * sin(t * 1.8 + i);
        const x =
          (i % 3 === 1 ? (night ? 146 : 44) : i % 3 === 2 ? 169 : 267) +
          19 * sin(i * 51) +
          5 * sin(t * 0.85 + i);
        const s = (0.5 + 0.5 * sin(t * (1.4 + pseudo(i) * 1.8) + i * 7)) ** 3;
        const alpha = s * (0.55 * intensityNow + flash * (step === 2 ? 0.8 : 0.34) + moon * 0.48);
        glow(shine, x, y, 4 + s * 12, 1 + s * 1.2, alpha);
        glow(mist, x + 3, y + 2, 5 * s, 1, alpha * 0.71);
      }
    }
    if (ambient || foam) wave(117, 295, phase(t / 2) * 2, 0.49 + foam * 0.45);
    if (ambient) wave(199, 438, phase((t + seed) / 9) * 9, 0.38);
    for (const w of state.waves) wave(w.x, w.y, t - w.born, w.strength, w.fast);
    for (const drop of state.drinks) {
      const elapsed = t - drop.born - 0.65;
      if (elapsed < 0) continue;
      wave(drop.x, drop.y, elapsed, 1.22);
      glow(shine, drop.x, drop.y, 107, 24, clamp(1 - elapsed / 1.24) * 0.57);
    }
    if (!night && step === 4 && flash > 0)
      spectrum.forEach((color, i) =>
        arc(color, 170, 373, 105 - i * 2.3, 44 - i * 2.4, 2.8, flash * 0.37, 186, 168),
      );
    c.restore();

    if (ambient || foam) {
      for (let i = 0; i < (soft ? 6 : 12); i++) {
        const p = phase(t * 0.46 + i * 0.618);
        glow(
          mist,
          113 + 19 * sin(i * 7) + p * 10,
          290 - p * 20,
          9 + p * 13,
          5 + p * 9,
          sin(p * Math.PI) * (0.16 * intensityNow + 0.22 * foam),
        );
        const q = phase(t * 1.52 + i * 0.33);
        dot(
          white,
          118 + cos(i * 7) * 22 * q,
          289 - 4 * q * (1 - q) * (5 + 6 * pseudo(i)),
          0.78,
          (1 - q) * (0.66 * intensityNow + foam),
        );
      }
    }

    if (night) {
      if (ambient || moon) {
        stars.forEach(([x, y], i) => {
          const alpha = 0.5 + 0.5 * sin(i + t * (0.67 + i * 0.05));
          glow(mist, x, y, 2.3, 2.3, alpha * (0.73 * intensityNow + moon * 0.2));
          dot(white, x, y, 0.65, alpha * (0.56 * intensityNow + moon * 0.2));
        });
        glow(shine, 265, 124, 42, 42, (0.24 + 0.055 * sin(t * 0.8)) * intensityNow + moon * 0.45);
        if (t > meteor + 1) meteor = t + 60 + 120 * Math.random();
        if (ambient && cloud < 0.6) fallingStar((t - meteor) / 0.88);
      }
      for (const s of state.sky) glow(mist, s.x, s.y, 4, 4, 0.8 * clamp(1 - (t - s.at) / 0.6));
      if (step === 4) fallingStar((u - 0.55) / 0.91);
      glow(gold, followX, followY, 46, 46, attract * 0.26);
      fireflies.forEach(({ x, y, speed }, i) => {
        if (!quiet.current && i >= fireflies.length - 3) return;
        const front = i % 6 === 0;
        const r = front ? 1.48 : i % 2 ? 0.76 : 1.05;
        const shift = speed * t + i * 9;
        let fx = x + sin(shift) * 21 + sin(shift * 2.75) * 4,
          fy = y + cos(shift * 0.9) * 15 + sin(shift * 1.7) * 6;
        const lure = i < 4 ? attract * (1 - 0.05 * i) : 0;
        const fox = i < 3 ? petGlow * (1 - lure) : 0;
        fx += (followX + cos(shift * 2) * 23 - fx) * lure;
        fy += (followY + sin(shift * 2) * 19 - fy) * lure;
        fx += (240 + sin(shift) * 14 - fx) * fox;
        fy += (301 + cos(shift) * 9 - fy) * fox;
        if (step === 3) {
          fx += (161 + cos(shift) * 49 - fx) * flash;
          fy += (345 + sin(shift) * 19 - fy) * flash;
        }
        if (step === 1 || step === 4) fy -= flash * (step === 4 ? 97 : 46) * speed;
        for (const drop of state.drinks) {
          const p = clamp((t - drop.born - 0.65) / 1.4);
          fy -= sin(p * Math.PI) * clamp(1 - Math.abs(fx - drop.x) / 120) * 18;
        }
        const power =
          (0.28 + 0.72 * ((1 + sin(shift * 2.3 + i)) * 0.5) ** 2) *
          Math.max(intensityNow, lure, fox, flash);
        if (ambient && power > 0.35 && !finger.held && !state.drinks.length && nearEar) {
          if ((fx - 217) ** 2 + (fy - 272) ** 2 < 20 ** 2) nearEar(t, true);
          else if ((fx - 264) ** 2 + (fy - 252) ** 2 < 20 ** 2) nearEar(t, false);
        }
        glow(gold, fx, fy, r * 10, r * 10, power * 0.85);
        dot(pollen, fx, fy, r, power);
        if (fy > 279 && fy < 347 && fx > 55 && fx < 196)
          glow(gold, fx, 362 + sin(shift) * 11, r * 3, r * 1.3, power * 0.4);
      });
      if (petGlow > 0)
        arc(
          pale,
          221,
          296 - (t - pet) * 11,
          3 + 3 * petGlow,
          3 + 3 * petGlow,
          0.7,
          0.57 * petGlow,
          0,
          342,
        );
    } else {
      if (ambient && t > nextLeaf) leafFall(t - nextLeaf, leafSeed);
      if (t > butterflyAt + 5) butterflyAt = t + 14 + Math.random() * 15;
      if (ambient && !wet) butterfly((t - butterflyAt) / 5, 29, 389);
      if (!wet && step === 2) butterfly(u / 2.73, 33, 401);
      if (step === 3 && u > 0) {
        for (let j = 0; j < 4; j++) leafFall(u * 2.29 - j * 0.26, 0.28 * j, true);
      }
      if (!wet) butterfly((t - pet) / 3, 207, 269);
      if (!wet) butterfly((t - state.flowersAt) / 3.25, finger.x < 180 ? 29 : 325, 411);
      for (let i = 0; i < (soft ? 10 : 19); i++) {
        const p = phase(t * 0.077 + pseudo(i + 13));
        const x = 14 + 293 * pseudo(i) + 22 * sin(t * 0.48 + i);
        const y = 89 + 184 * p;
        const k = i < 6 ? attract * 0.89 : 0;
        const alpha = sin(p * Math.PI) * Math.max(k, intensityNow * 0.69, flash);
        const px = x + (followX + 18 * sin(t + i) - x) * k,
          py = y + (followY + 22 * cos(t + i) - y) * k;
        glow(gold, px, py, 4, 4, alpha);
        dot(pollen, px, py, 0.91, alpha);
      }
      glow(shine, 215, 281, 59, 38, petGlow * 0.36);
      if (flash > 0) glow(shine, 157, 343, 135, 19, flash * 0.31);
    }
    if (wet && ambient && air) {
      curtain ??= createRain(soft, night);
      curtain(c, t, air);
    }
    for (const splash of state.drinks) {
      const p = (t - splash.born) / 0.65;
      if (p < 0 || p > 1) continue;
      const start = { x: 180, y: splash.startY };
      const { x, y } = flight(p, start, splash);
      for (let j = 1; j <= 6; j++) {
        const pt = flight(Math.max(0, p - j * 0.013), start, splash);
        glow(aqua, pt.x, pt.y, 6, 6, 0.32 * (1 - j / 7));
      }
      glow(aqua, x, y, 19, 19, 0.88);
      dot(white, x, y, 4.76, 0.93);
      glow(aqua, x + 0.5, y + 1, 5, 5, 0.9);
      dot(white, x - 1.4, y - 1.7, 1.42, 1);
    }
  }
  return { draw, water: (x: number, y: number) => mask.contains(x, y) };
}
