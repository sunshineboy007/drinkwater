import {
  Skia,
  BlendMode,
  BlurStyle,
  TileMode,
  FilterMode,
  MipmapMode,
  type SkImage,
  type SkCanvas,
} from '@shopify/react-native-skia';
import { firefly, visitFrame, visitOpacity } from '../../utils/foxVisit';

// Contours are in local 512 x 256 cel coordinates. The shoulder overlaps the
// fixed illustration, while the muzzle and ears have independent silhouettes.
const sunlight = [
  'M296 172 Q277 135 259 139 Q246 141 234 156 Q213 169 216 154 L224 139 L214 119 L218 96 Q184 43 210 68 Q201 48 247 79 L286 68 L349 105',
  'M296 172 Q269 111 222 146 Q198 154 207 141 L216 122 L212 102 L216 87 Q181 37 214 62 Q207 46 247 76 L284 66 L349 105',
  'M296 172 Q257 108 216 131 Q185 138 188 122 L211 111 L209 91 L213 79 Q191 26 214 47 Q208 24 252 63 L284 62 L349 105',
  'M296 172 Q252 104 215 116 Q184 124 185 105 Q211 100 212 82 L220 64 Q201 14 220 34 Q216 16 253 49 L287 57 L349 105',
  'M296 172 Q258 96 220 101 Q197 103 193 89 Q214 83 216 63 L225 48 Q208 9 232 31 Q225 0 268 47 L298 61 L349 105',
  'M296 172 Q251 117 242 98 Q238 92 217 92 Q201 91 201 78 L222 69 L229 47 Q218 3 248 40 L256 35 Q278 -18 287 51 L349 105',
  'M296 172 Q249 123 241 100 Q238 94 218 95 Q203 94 205 82 L220 74 L226 50 Q207 -6 246 42 L255 35 Q279 -19 287 51 L349 105',
  'M296 172 Q248 130 240 101 Q212 107 212 92 L220 84 L219 70 L223 61 Q186 -7 239 44 L253 37 Q278 -18 287 51 L349 105',
  'M296 172 L229 106 L215 96 L218 73 Q171 1 232 42 L253 37 Q276 -19 288 50 L349 105',
  'M296 172 L225 104 L216 91 L221 76 Q166 5 232 49 L257 38 Q278 -20 289 52 L349 105',
  'M296 172 L231 110 L217 104 L218 85 Q161 22 227 53 L250 42 Q267 -18 284 54 L349 105',
  'M296 172 L228 116 L215 113 L219 94 Q152 45 222 58 L245 47 Q257 -16 280 55 L349 105',
].map((d) => d + ' L360 149 L313 182 Z');

const moonlight = [
  'M189 198 L185 164 Q111 87 191 120 L226 87 Q237 30 260 81 L319 73',
  'M189 198 L185 164 Q111 87 191 120 L226 87 Q237 30 260 81 L319 73',
  'M189 198 L185 162 Q111 84 190 117 L225 87 Q234 22 261 81 L319 73',
  'M190 197 L185 154 Q111 74 193 106 L227 81 Q239 11 265 81 L319 73',
  'M208 195 L186 149 Q115 66 192 100 L225 76 Q240 7 266 81 L319 73',
  'M230 194 L215 174 Q169 187 177 162 L191 150 L190 124 Q123 48 202 86 L225 72 Q239 -1 271 78 L319 73',
  'M230 194 L208 165 Q172 171 168 148 Q190 138 189 119 L193 106 Q136 37 207 78 L227 68 Q247 -11 277 70 L319 73',
  'M230 194 L204 155 Q161 151 161 136 Q186 124 188 100 Q164 32 213 72 L232 64 Q258 -11 284 73 L319 73',
  'M230 194 L202 142 Q160 140 151 113 Q184 110 189 94 L198 77 Q181 14 219 64 L238 56 Q261 -13 282 66 L319 73',
  'M224 194 L197 135 Q151 128 150 101 Q181 104 193 88 L203 71 Q196 12 226 64 L239 56 Q264 -6 288 69 L319 73',
  'M216 194 L197 128 Q152 116 151 87 Q181 96 195 84 L211 70 Q216 4 241 58 Q284 -3 289 70 L319 73',
  'M216 194 L194 115 Q146 92 155 68 Q181 82 204 74 L225 59 Q237 12 251 53 Q294 6 294 70 L319 73',
].map((d) => d + ' L310 164 L279 199 Z');

function texture(img: SkImage, x = 0, y = 0) {
  const m = Skia.Matrix();
  m.translate(x, y);
  return img.makeShaderOptions(
    TileMode.Clamp,
    TileMode.Clamp,
    FilterMode.Linear,
    MipmapMode.None,
    m,
  );
}

export function createVisitor(dark: boolean, sheet: SkImage, plate: SkImage) {
  const edge = Skia.Paint();
  edge.setShader(texture(plate));
  edge.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 3, true));
  const cover = Skia.Path.MakeFromSVGString(
    dark
      ? 'M509 649 L580 646 L617 598 L663 581 L661 657 L650 730 L557 742 L538 701Z'
      : 'M478 522 L518 530 L523 506 L580 531 L616 519 L630 581 L631 671 L612 691 L598 670 L560 683 L493 701 L483 656 L503 642 L493 588Z',
  )!;
  const mask = Skia.Shader.MakeLinearGradient(
    Skia.Point(dark ? 282 : 281, dark ? 155 : 122),
    Skia.Point(dark ? 325 : 333, dark ? 181 : 153),
    [Skia.Color('white'), Skia.Color('#ffffff00')],
    null,
    TileMode.Clamp,
  );
  const frames = (dark ? moonlight : sunlight).map((d, i) => {
    const p = Skia.Paint();
    p.setAntiAlias(true);
    p.setShader(
      Skia.Shader.MakeBlend(
        BlendMode.SrcIn,
        mask,
        texture(sheet, -512 * (i % 3), -256 * Math.floor(i / 3)),
      ),
    );
    p.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 1, true));
    return { p, shape: Skia.Path.MakeFromSVGString(d)! };
  });
  const opacity = Skia.Paint();
  const region = Skia.XYWHRect(400, 390, 390, 410);
  const light = Skia.Paint();
  light.setShader(
    Skia.Shader.MakeRadialGradient(
      Skia.Point(0, 0),
      23,
      ['#fffef0', '#ffffac', '#ffda5080', '#ffca2500'].map((v) => Skia.Color(v)),
      [0, 0.1, 0.33, 1],
      TileMode.Clamp,
    ),
  );
  return (c: SkCanvas, t: number) => {
    const alpha = visitOpacity(dark, t);
    if (alpha > 0) {
      const { p, shape } = frames[visitFrame(dark, t)];
      // Fade the clean background and the new silhouette as one composite.
      if (alpha < 1) {
        opacity.setAlphaf(alpha);
        c.saveLayer(opacity, region);
      }
      c.drawPath(cover, edge);
      c.save();
      if (dark) {
        c.translate(343, 525);
        c.scale(1.2, 1.2);
      } else {
        c.translate(157, 420);
        c.scale(1.61, 1.61);
      }

      c.drawPath(shape, p);
      c.restore();
      if (alpha < 1) c.restore();
    }
    if (dark) {
      const f = firefly(t);
      c.save();
      c.translate(f.x, f.y);
      light.setAlphaf(f.alpha);
      c.drawCircle(0, 0, 23, light);
      c.restore();
    }
  };
}
