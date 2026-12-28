import {
  Skia,
  FontWeight,
  TextAlign,
  FilterMode,
  MipmapMode,
  loadData,
  type SkCanvas,
  type SkImage,
} from '@shopify/react-native-skia';
import type { Postcard } from '../types';
import { dateRange, totals, weekEnd } from '../utils/postcards';
import { stages } from '../utils/ecology';

export const letterArt = {
  sun: require('../assets/letter-sun.png'),
  moon: require('../assets/letter-moon.png'),
  journal: require('../assets/letter-journal.png'),
};
const grouped = (v: number) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const rect = Skia.XYWHRect.bind(Skia);

export async function loadLetterArt(card: Postcard, back: boolean) {
  const source = back
    ? card.scene.night
      ? require('../assets/oasis-night.png')
      : require('../assets/oasis-day.png')
    : letterArt[card.style];
  return loadData(source, Skia.Image.MakeImageFromEncoded.bind(Skia.Image));
}

// A single display list drives the reader and the high resolution PNG. All
// coordinates are print coordinates, independent of the phone's font scale.
export function paintLetter(c: SkCanvas, card: Postcard, back: boolean, image: SkImage) {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  const { ml, avg, met, unknown, points } = totals(card.facts);
  const dark = card.style === 'moon';
  const ink = back ? '#29483c' : dark ? '#ffe2a8' : card.style === 'sun' ? '#00514a' : '#345531';
  const accent = back ? '#a45639' : dark ? '#fff9e7' : ink;
  const builder = Skia.ParagraphBuilder.Make({ textAlign: TextAlign.Left });
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    width: number,
    color = ink,
    align = TextAlign.Center,
    serif = false,
  ) {
    builder.reset();
    builder.pushStyle({
      color: Skia.Color(color),
      fontSize: size,
      fontFamilies: [serif ? 'serif' : 'sans-serif'],
      fontStyle: { weight: serif ? FontWeight.Bold : FontWeight.Medium },
    });
    builder.addText(value);
    const p = builder.build();
    p.layout(8000);
    const length = p.getLongestLine(),
      scale = Math.min(1, width / Math.max(1, length));
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    p.paint(
      c,
      align === TextAlign.Center ? -length / 2 : align === TextAlign.Right ? -length : 0,
      -p.getHeight() / 2,
    );
    c.restore();
    p.dispose();
  }
  function box(x: number, y: number, w: number, h: number, color: string) {
    paint.setColor(Skia.Color(color));
    c.drawRect(rect(x, y, w, h), paint);
  }
  function disk(x: number, y: number, r: number, color: string) {
    paint.setColor(Skia.Color(color));
    c.drawCircle(x, y, r, paint);
  }
  if (!back) {
    c.drawImageRectOptions(
      image,
      rect(0, 0, image.width(), image.height()),
      rect(0, 0, 1080, 1440),
      FilterMode.Linear,
      MipmapMode.None,
      paint,
    );
    const [dx, dy] = card.style === 'sun' ? [810, 284] : dark ? [540, 320] : [666, 294];
    text(dateRange(card.week), dx, dy, 36, 280);
    const base = dark ? 976 : 1036;
    text('本 周 饮 水', 540, base, 39, 348, accent);
    for (const x of [307, 716]) box(x, base, 57, 2, dark ? '#ffcf76' : '#c39552');
    text(grouped(ml) + ' ml', 540, base + 100, 125, 675, ink, TextAlign.Center, true);
    text(
      '达标 ' + met + ' 天     ·     日均 ' + grouped(avg) + ' ml',
      540,
      base + 211,
      42,
      820,
      accent,
    );
    box(346, base + 263, 388, 2, dark ? '#dbb679' : '#d5b581');
    text(
      unknown
        ? '另有 ' + unknown + ' 杯容量未知，仅统计已知毫升数。'
        : '谢谢你，又陪我度过了一周。',
      540,
      base + 319,
      36,
      860,
      accent,
    );
  } else {
    c.clear(Skia.Color('#fff6df'));
    box(20, 20, 1040, 1400, '#c7a777');
    box(23, 23, 1034, 1394, '#fff9e9');
    text('饮山 · 山间来信', 88, 111, 49, 580, ink, TextAlign.Left, true);
    text(
      card.week.replace(/-/g, '.') + '  —  ' + weekEnd(card.week).replace(/-/g, '.'),
      90,
      185,
      32,
      593,
      accent,
      TextAlign.Left,
    );
    // Perforations, a portrait stamp and three postmark lines.
    box(780, 69, 211, 216, '#cbb996');
    for (let j = 0; j < 11; j++)
      for (const k of [0, 1]) {
        disk(785 + j * 20, 69 + k * 216, 6, '#fff9e9');
        disk(780 + k * 211, 76 + j * 20, 6, '#fff9e9');
      }
    paint.setColor(Skia.Color('white'));
    c.drawImageRectOptions(
      image,
      card.scene.night ? rect(494, 537, 405, 405) : rect(475, 470, 424, 424),
      rect(795, 85, 181, 184),
      FilterMode.Linear,
      MipmapMode.None,
      paint,
    );
    for (let j = 0; j < 3; j++) {
      const y = 205 + j * 19;
      const line = Skia.Path.MakeFromSVGString(
        'M657 ' + y + ' q42 -17 88 0 t88 0 v3 q-44 17 -88 0 t-88 0Z',
      );
      if (line) {
        paint.setColor(Skia.Color('#996042a0'));
        c.drawPath(line, paint);
        line.dispose();
      }
    }
    text('亲爱的朋友，', 92, 326, 50, 880, ink, TextAlign.Left, true);
    card.body.split('\n').forEach((line, index) => {
      if (line) text(line, 92, 435 + index * 79, 43, 890, ink, TextAlign.Left);
    });
    text('你的 ' + card.scene.name, 979, 1036, 49, 784, accent, TextAlign.Right, true);
    box(89, 1110, 900, 2, '#d7c6a2');
    text(
      '相伴第 ' +
        card.scene.age +
        ' 天    ·    ' +
        stages[card.scene.stage].name +
        '    ·    本周生命力 +' +
        points,
      540,
      1174,
      35,
      882,
    );
    card.facts.rows.forEach((row, index) => {
      const x = 165 + index * 125;
      disk(x, 1277, 37, row.met ? '#246959' : '#e6e1c9');
      text('一二三四五六日'[index], x, 1276, 34, 58, row.met ? '#fffaf1' : ink);
      text(row.unknown ? '含旧记录' : row.ml ? grouped(row.ml) : '—', x, 1354, 29, 109, ink);
    });
  }
  // The Android paragraph builder is a managed host object in Skia 2.6.
  builder.dispose?.();
  paint.dispose();
}

export function letterPng(card: Postcard, back: boolean, image: SkImage) {
  const surface = Skia.Surface.Make(1080, 1440);
  if (!surface) throw Error('画布创建失败');
  try {
    paintLetter(surface.getCanvas(), card, back, image);
    surface.flush();
    const snap = surface.makeImageSnapshot();
    try {
      return snap.encodeToBytes();
    } finally {
      snap.dispose();
    }
  } finally {
    surface.dispose();
  }
}
