import {
  Skia,
  BlendMode,
  TileMode,
  FilterMode,
  MipmapMode,
  type SkCanvas,
  type SkImage,
} from '@shopify/react-native-skia';
import { wingFrame } from '../../utils/foxVisit';
import { dayPerches, type Flight } from '../../utils/dayFlight';

const path = (d: string) => Skia.Path.MakeFromSVGString(d)!;
function ink(color: string) {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  return p;
}

// Feather a neighbouring section of the unoccupied cliff over the painted insect.
// This patch stays still even when the wings are completely folded.
export function createYellowButterfly(plate: SkImage, wings?: SkImage) {
  const cliff = ink('#ffffff');
  const fade = Skia.Shader.MakeRadialGradient(
    Skia.Point(443, 625),
    58,
    ['#ffffffff', '#ffffffff', '#ffffff00'].map((v) => Skia.Color(v)),
    [0, 0.76, 1],
    TileMode.Clamp,
  );
  const matrix = Skia.Matrix();
  matrix.translate(-106, -7);
  const stone = plate.makeShaderOptions(
    TileMode.Clamp,
    TileMode.Clamp,
    FilterMode.Linear,
    MipmapMode.None,
    matrix,
  );
  cliff.setShader(Skia.Shader.MakeBlend(BlendMode.SrcIn, fade, stone));
  const edge = ink('#392113'),
    cream = ink('#fff8d7'),
    amber = ink('#f1a62a'),
    gold = ink('#ffe35b');
  gold.setShader(
    Skia.Shader.MakeLinearGradient(
      Skia.Point(-21, -45),
      Skia.Point(9, 0),
      ['#ff7920', '#ffba29', '#ffe13e', '#f69317'].map((v) => Skia.Color(v)),
      [0, 0.37, 0.7, 1],
      TileMode.Clamp,
    ),
  );
  // Fore- and hindwings hinge along the thorax, with a small delay in the lower pair.
  const fore = path('M1 0 Q-28 -22 -28 -47 C-29 -57 -16 -53 -11 -50 L9 -40 Q14 -37 9 -25 L4 -4Z');
  const foreGold = path('M0 -2 Q-14 -16 -19 -30 L-12 -34 L-7 -42 L8 -36 L7 -25Z');
  const veins = path(
    'M-2 -4 Q-9 -19 -14 -34 L-12 -36 L-7 -22 Q-8 -33 -7 -42 L-5 -42 Q-6 -23 0 -5 Q0 -26 2 -32 L2 -39 L4 -38 L4 -32 L9 -34 L9 -32 L4 -30 Q2 -22 2 -4Z',
  );
  const hind = path('M1 -1 Q2 -23 15 -30 C22 -34 34 -28 36 -18 Q38 -8 33 -6 Q21 -4 9 1Z');
  const hindGold = path('M3 -2 Q10 -26 16 -26 Q25 -27 29 -19 L29 -9 L9 -1Z');
  const hindLines = path(
    'M4 -2 Q11 -18 19 -26 L21 -26 Q12 -14 11 -11 L27 -23 L28 -20 L9 -6 L29 -15 L30 -13 L7 -2Z',
  );
  const spots = [
    [-24, -46, 1.65],
    [-23, -40, 1.45],
    [-20, -45, 1.1],
    [-18, -37, 2.1],
    [-17, -42, 1.2],
    [-13, -47, 1.4],
    [-11, -38, 1.5],
    [1, -40, 1],
  ];
  const body = path('M-6 -1 Q-3 -5 4 -3 C9 -1 19 -2 20 1 Q20 4 7 2 Q-3 5 -6 1Z');
  const stripe = path('M3 -1 L15 0 Q20 2 14 2Z');
  const feelers = path('M-5 0 Q-12 -6 -20 -4 Q-13 -7 -5 -1 L-6 0 Q-14 1 -18 5 Q-14 0 -5 -1Z');
  function wing(c: SkCanvas, side: number, beat: number, bank: number) {
    // Project a stroke in the plane perpendicular to the body into the side view.
    const angle = 0.91 + 0.82 * beat;
    const height = 0.79 * Math.cos(angle) + side * (0.54 + bank * 0.18) * Math.sin(angle);
    c.save();
    c.skew(0, side * 0.045);
    c.scale(side === 1 ? 1 : 0.77, Math.abs(height) < 0.015 ? 0.015 : height);
    c.skew(-side * (0.18 + 0.1 * beat), 0);
    c.save();
    c.rotate(-6 * beat, 1, 0);
    c.drawPath(hind, edge);
    c.drawPath(hindGold, gold);
    c.drawPath(hindLines, edge);
    for (let i = 0; i < 5; i++) c.drawCircle(31 + 2 * Math.sin(i * 0.9), -9 - 3 * i, 1.05, cream);
    c.restore();
    c.drawPath(fore, edge);
    c.drawPath(foreGold, gold);
    c.drawPath(veins, edge);
    for (const [x, y, r] of spots) c.drawCircle(x, y, r, cream);
    c.restore();
  }
  const brush = ink('#ffffff');
  const sprites = [0, 1, 2, 3].map((i) => ({
    src: Skia.XYWHRect(115 + 580 * (i % 2), i < 2 ? 1 : 681, 520, 520),
    dst: Skia.XYWHRect(-260 * 0.14, -(i < 2 ? 412 : 272) * 0.14, 520 * 0.14, 520 * 0.14),
  }));
  const clear = (c: SkCanvas) => c.drawCircle(443, 625, 58, cliff);
  function draw(c: SkCanvas, f: Flight, visitTime?: number) {
    c.save();
    c.translate(f.x, f.y);
    if (wings) {
      const i = visitTime === undefined ? Math.floor(1.99 + 1.98 * f.beat) : wingFrame(visitTime);
      const { src, dst } = sprites[i];
      c.rotate((f.roll - 31) * 0.58, 0, 0);
      c.drawImageRectOptions(wings, src, dst, FilterMode.Linear, MipmapMode.None, brush);
      c.restore();
      return;
    }
    c.rotate(f.roll, 0, 0);
    wing(c, -1, f.beat, f.bank);
    wing(c, 1, f.beat, f.bank);
    c.drawPath(body, edge);
    c.drawPath(feelers, edge);
    c.drawCircle(-5, 0, 2.5, edge);
    c.drawPath(stripe, amber);
    c.restore();
  }
  return { clear, draw };
}

// Keep the unlocked smaller butterflies at their existing perches.
export function createSwarm(stage: number, soft: boolean) {
  const dark = ink('#30445b'),
    blue = ink('#65ddff'),
    yellow = ink('#ffe694');
  const shape = path('M0 1 C-28 -36 -35 -16 -17 0 Q-20 18 -1 7Z');
  const fill = path('M-2 -1 C-25 -30 -32 -15 -15 0 Q-18 15 -2 6Z');
  const perches = dayPerches.slice(0, stage * 3);
  return (c: SkCanvas, t: number) => {
    const u = t * (soft ? 0.61 : 1);
    perches.forEach(([x, y], i) => {
      const a = u * (0.85 + 0.09 * i) + i * 14;
      const sweep = 0.67 + 0.32 * Math.sin(7.2 * a + 0.57 * Math.sin(2 * a));
      const size = i % 3 ? 0.52 : 0.78;
      c.save();
      c.translate(x + 14 * Math.sin(a), y + 10 * Math.sin(a * 1.65) + 1.5 * sweep);
      c.rotate((i % 2 ? -24 : 32) + 13 * Math.cos(a), 0, 0);
      c.scale(size * sweep, size);
      for (let k = 0; k < 2; k++) {
        c.drawPath(shape, dark);
        c.drawPath(fill, i % 2 ? yellow : blue);
        c.scale(-1, 1);
      }
      c.drawLine(0, -5, 0, 10, dark);
      c.restore();
    });
  };
}
