import {
  Skia,
  BlendMode,
  BlurStyle,
  TileMode,
  FilterMode,
  MipmapMode,
  type SkCanvas,
  type SkImage,
} from '@shopify/react-native-skia';
import type { Atmosphere, Phase } from '../../utils/environment';
import { createYellowButterfly } from './YellowButterfly';

export type Plate = Phase | 'cloud' | 'ledge';
export function layers(a: Atmosphere): Plate[] {
  const base = a.phase === 'night' ? 'night' : 'day';
  if (a.from === a.to && base === a.phase && !a.cloud && !a.rain) return [];
  const list = new Set<Plate>([base, a.from, a.to]);
  if (a.cloud > 0) list.add('cloud');
  if (a.rain > 0.08 && base === 'day') list.add('ledge');
  return Array.from(list);
}

// All plates share the original 899 × 1750 camera. Register the fox and the
// butterfly to the exact source used by their animated sprites, including
// during crossfades when one of the paintings contains a sleeping fox.
export function drawClimate(c: SkCanvas, a: Atmosphere, images: Partial<Record<Plate, SkImage>>) {
  const area = Skia.XYWHRect(0, 0, 899, 1750);
  const paint = Skia.Paint();
  const layer = (name: Plate, alpha: number) => {
    const img = images[name]!;
    paint.setAlphaf(alpha);
    c.drawImageRectOptions(
      img,
      Skia.XYWHRect(0, 0, img.width(), img.height()),
      area,
      FilterMode.Linear,
      MipmapMode.None,
      paint,
    );
  };
  const texture = (img: SkImage) =>
    img.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Linear, MipmapMode.None);
  layer(a.from, 1);
  if (a.to !== a.from) layer(a.to, a.mix);
  const weight = (phase: Phase) =>
    (a.from === phase ? 1 - a.mix : 0) + (a.to === phase ? a.mix : 0);
  const night = weight('night'),
    day = weight('day');
  if (a.cloud) {
    const strength = day + 0.57 * (1 - night - day);
    if (strength > 0) layer('cloud', a.cloud * strength);
    if (night) {
      const sky = Skia.Paint();
      sky.setColorFilter(
        Skia.ColorFilter.MakeMatrix([
          0.24, 0, 0, 0, 0, 0, 0.35, 0, 0, 0, 0, 0, 0.53, 0, 0, 0, 0, 0, 1, 0,
        ]),
      );
      const fade = Skia.Shader.MakeLinearGradient(
        Skia.Point(0, 310),
        Skia.Point(0, 559),
        [Skia.Color('#ffffffff'), Skia.Color('#ffffff00')],
        null,
        TileMode.Clamp,
      );
      sky.setShader(Skia.Shader.MakeBlend(BlendMode.SrcIn, fade, texture(images.cloud!)));
      sky.setAlphaf(a.cloud * night);
      c.drawRect(area, sky);
    }
  }
  const patch = Skia.Paint();
  patch.setShader(texture(images[a.phase === 'night' ? 'night' : 'day']!));
  patch.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 8, true));
  c.drawPath(
    Skia.Path.MakeFromSVGString(
      a.from === 'night' || a.to === 'night'
        ? 'M375 563 L454 563 L479 495 L650 495 L775 540 L948 560 L948 876 L602 874 L509 795 L473 710 L375 695Z'
        : 'M392 575 L478 569 L480 515 L523 501 L666 513 L795 573 L940 646 L940 850 L631 867 L641 806 L598 798 L608 705 L567 688 L494 700 L470 664 L393 674Z',
    )!,
    patch,
  );
  if (a.rain > 0.08 && a.phase !== 'night') createYellowButterfly(images.ledge!).clear(c);
}
