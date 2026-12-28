import { BlendMode, Skia, VertexMode, type SkCanvas } from '@shopify/react-native-skia';
import { createShoal, links, type FishInput } from '../../utils/shoal';
import type { Point } from '../../utils/motion';

// A continuous ribbon with a dark flank and a sunlit edge. Each fin is
// attached to the local spine tangent instead of rotating the whole fish.
export function createFish(night: boolean, stage: number, soft: boolean) {
  const swim = createShoal(stage, night, soft);
  const palettes = (
    night
      ? [
          ['#165589', '#59bfdf', '#c8faff'],
          ['#254d87', '#91bbee', '#f0ffff'],
        ]
      : [
          ['#a55a2a', '#ffbb51', '#fff8ac'],
          ['#236d82', '#83c9c5', '#f4fff6'],
          ['#854e33', '#efac6a', '#fff8d6'],
          ['#177782', '#7adddd', '#eefff8'],
        ]
  ).map((row) => row.map((v) => Skia.Color(v)));
  const p = Skia.Paint(),
    eye = Skia.Paint(),
    shadow = Skia.Paint();
  for (const paint of [p, eye, shadow]) paint.setAntiAlias(true);
  eye.setColor(Skia.Color('#10353c'));
  shadow.setColor(Skia.Color('#002438'));
  const widths = [
    0.15, 2.45, 3.72, 4.34, 4.65, 4.55, 4.15, 3.6, 3.02, 2.32, 1.67, 1.25, 1, 1, 1.1, 1,
  ];
  // MakeVertices copies its input. Reuse the same geometry buffer for each
  // fish and compute fixed topology / palette assignments once per scene.
  const bodyCount = (links + 1) * 4;
  const points: Point[] = Array.from({ length: bodyCount + 16 }, () => ({ x: 0, y: 0 }));
  const indices: number[] = [];
  for (let j = 1; j <= links; j++) {
    for (let k = 4 * j; k < 4 * j + 3; k++) indices.push(k - 4, k - 3, k, k, k - 3, k + 1);
  }
  for (const n of [bodyCount, bodyCount + 8]) {
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3, n + 4, n + 5, n + 6, n + 4, n + 6, n + 7);
  }
  const sides = [-1, 1];
  const shades = palettes.map(([dark, mid, light]) => {
    const colors = [];
    for (let j = 0; j <= links; j++) colors.push(mid, dark, mid, light);
    for (let i = 0; i < 2; i++) colors.push(mid, light, mid, dark, dark, mid, light, mid);
    return colors;
  });
  const amplitudes = widths.map((_, j) => 0.17 + 5 * (j / links) ** 2.3);
  const cx = new Float32Array(links + 1),
    cy = new Float32Array(links + 1);
  const nx = new Float32Array(links + 1),
    ny = new Float32Array(links + 1);
  const { cos, sin, atan2 } = Math;
  let index = 0;
  function at(j: number, r: number) {
    const pt = points[index++];
    pt.x = cx[j] + r * nx[j];
    pt.y = cy[j] + r * ny[j];
  }
  return (c: SkCanvas, t: number, state: FishInput) => {
    const school = swim(t, state);
    for (let i = 0; i < school.length; i++) {
      const { spine, phase, depth, speed, length } = school[i];
      const scale = (length / 46) * (0.89 + 0.15 * depth);
      const palette = i % palettes.length;
      const light = palettes[palette][2];
      index = 0;
      for (let j = 0; j <= links; j++) {
        const q = spine[Math.max(0, j - 1)],
          r = spine[Math.min(links, j + 1)];
        const a = atan2((r.y - q.y) / 0.7, r.x - q.x),
          u = j / links;
        const wave = sin(phase - u * 6.1) * amplitudes[j] * (0.62 + speed * 0.009);
        nx[j] = -sin(a) * scale;
        ny[j] = cos(a) * scale * 0.7;
        cx[j] = spine[j].x + wave * nx[j];
        cy[j] = spine[j].y + wave * ny[j];
        const w = widths[j];
        at(j, -w);
        at(j, -w * 0.34);
        at(j, w * 0.52);
        at(j, w);
      }
      for (const side of sides) {
        const fin = side * (7.6 + sin(phase * 0.67 + side) * 0.82);
        at(3, side * 3);
        at(5, fin);
        at(6, fin);
        at(5, side * 3);
        at(11, 0);
        at(14, side * 4.1);
        at(15, side * 4.7);
        at(13, 0);
      }
      const mesh = Skia.MakeVertices(VertexMode.Triangles, points, null, shades[palette], indices);
      const alpha = (night ? 0.44 : 0.53) + 0.29 * depth;
      try {
        shadow.setAlphaf(0.16 * depth);
        c.save();
        c.translate(2, 8 - depth * 3);
        c.drawVertices(mesh, BlendMode.Src, shadow);
        c.restore();
        p.setAlphaf(alpha);
        c.drawVertices(mesh, BlendMode.Dst, p);
      } finally {
        mesh.dispose();
      }
      eye.setAlphaf(alpha);
      for (const side of sides) {
        const r = side * 1.95;
        c.drawCircle(cx[1] + r * nx[1], cy[1] + r * ny[1], 0.76 * scale, eye);
      }
      p.setColor(light);
      for (let j = 3; j <= 10; j++) {
        const glint = Math.max(0, sin(cx[j] * 0.15 + cy[j] * 0.27 + t * 2.4));
        p.setAlphaf((0.22 + 0.64 * glint ** 4) * alpha);
        c.drawCircle(cx[j], cy[j], 0.58 * scale, p);
      }
    }
  };
}
