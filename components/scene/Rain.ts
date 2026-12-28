import { Skia, StrokeCap, type SkCanvas } from '@shopify/react-native-skia';
import type { Wave } from '../../utils/motion';
import type { Atmosphere } from '../../utils/environment';
const frac = (x: number) => x - Math.floor(x);
const noise = (x: number) => frac(Math.sin(81.5 * x + 17.9) * 6413.25);
export function rainHit(t: number): Wave {
  const n = Math.floor(t / 9.7);
  return {
    x: 85 + noise(n) * 105,
    y: 329 + noise(n + 0.2) * 46,
    born: n * 9.7,
    strength: 0.57,
    fast: false,
  };
}
// Three depths share the scene clock. The denser far curtain ends at the
// opposite shore, the near drops clear the water behind the controls.
export function createRain(soft: boolean, night: boolean) {
  const bands = [
    { count: 53, speed: 161, h: 303, len: 7, w: 0.53, a: 0.37 },
    { count: 34, speed: 252, h: 461, len: 12, w: 0.78, a: 0.46 },
    { count: 9, speed: 373, h: 577, len: 21, w: 1.02, a: 0.3 },
  ].map((b, i) => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setStrokeCap(StrokeCap.Round);
    p.setStrokeWidth(b.w);
    p.setColor(Skia.Color(night ? '#b1dcff' : '#effbff'));
    const drops = Array.from({ length: Math.floor(b.count * (soft ? 0.5 : 1)) }, (_, k) => {
      const s = 100 * i + k;
      return {
        x: noise(s),
        y: noise(s + 0.1),
        v: 0.8 + 0.4 * noise(s + 0.2),
        length: b.len * (0.65 + 0.7 * noise(s + 0.4)),
      };
    });
    return { ...b, drops, p };
  });
  return (c: SkCanvas, t: number, a: Atmosphere) => {
    const slope = 0.21 * a.wind + 0.026 * Math.sin(t * 0.95) + 0.02;
    for (const b of bands) {
      b.p.setAlphaf(b.a * a.rain * (night ? 0.8 : 1));
      for (const d of b.drops) {
        const fall = d.y + (t * d.v * b.speed) / b.h;
        const y = frac(fall) * b.h;
        const x = frac(d.x + 0.618 * Math.floor(fall) + (slope * y) / 400) * 400 - 20;
        if ((y < 100 && x < 218) || (y < 242 && x < 33)) continue;
        c.drawLine(x - slope * d.length, y - d.length, x, y, b.p);
      }
    }
  };
}
