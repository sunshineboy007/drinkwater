import {
  Skia,
  ClipOp,
  BlurStyle,
  FilterMode,
  MipmapMode,
  TileMode,
  type SkCanvas,
  type SkImage,
  type SkPath,
} from '@shopify/react-native-skia';
import type { FoxPose } from '../../utils/fox';

const path = (d: string) => Skia.Path.MakeFromSVGString(d)!;
function paint(color: string) {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  return p;
}

// The toes, chin, belly and contact shadows belong to the stationary painting.
// Each ear pivots within its own tuft of fur. Only the exposed rim uses the clean plate.
export function createFoxPainter(night: boolean, art: SkImage, plate: SkImage) {
  const texture = paint('#ffffff'),
    lash = paint('#291309'),
    iris = paint('#965426'),
    glint = paint('#ffe4ae');
  const region = Skia.XYWHRect(465, 500, 425, 360);
  // The jaw and the two ear roots share the neck pivot. The ruff overlaps the
  // moving cheek, keeping the far shoulder planted when the nose follows a wave.
  const head = path(
    'M499 679 Q496 672 507 664 Q527 645 505 622 L513 621 L505 608 L514 611 L508 602 L519 604 L515 591 Q486 550 491 535 L527 548 Q521 513 536 522 L574 544 L590 536 L594 542 L607 533 L614 545 L629 539 L635 554 Q627 579 648 607 L638 616 L651 623 L641 626 L655 638 L637 635 L643 651 L622 645 L604 665 Q583 653 553 678 Q532 693 499 679Z',
  );
  const behind = path(
    'M492 688 L490 665 L511 643 L494 607 L503 599 L501 583 L483 548 L488 527 L517 536 Q519 506 536 514 L572 534 L620 525 L590 595 L599 664 Q580 664 555 686 Q529 697 492 688Z',
  );
  function edgePaint(img: SkImage, blur: number) {
    const p = paint('#ffffff');
    p.setShader(
      img.makeShaderOptions(TileMode.Clamp, TileMode.Clamp, FilterMode.Linear, MipmapMode.None),
    );
    p.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, blur, true));
    return p;
  }
  const furBlend = night ? undefined : edgePaint(art, 2.4);
  const cliffBlend = night ? undefined : edgePaint(plate, 3.1);
  const back = path(
    night
      ? 'M664 612 Q744 565 820 627 Q864 667 872 739 L864 743 Q839 694 813 677 Q758 641 715 651 L667 662Z'
      : 'M601 558 L626 528 Q680 526 760 594 L795 612 L816 642 Q752 636 714 693 L668 691 Q651 635 609 619Z',
  );
  const bib = path('M595 658 Q631 653 663 676 L658 712 L627 691Z');
  const ears = night
    ? [
        {
          x: 568,
          y: 692,
          mask: path('M571 654 L516 653 L520 670 L556 712 L566 679Z'),
          fur: path('M573 657 Q527 651 522 661 Q519 671 558 712 Q585 696 592 682Z'),
        },
        {
          x: 650,
          y: 651,
          mask: path('M637 612 Q655 579 661 600 L664 612Z'),
          fur: path('M615 642 Q645 590 656 594 Q666 594 670 650 L651 667Z'),
        },
      ]
    : [
        {
          x: 528,
          y: 582,
          mask: path('M520 593 Q489 563 489 533 L530 549Z'),
          fur: path('M528 597 Q492 567 490 534 L531 552 L539 586Z'),
        },
        {
          x: 569,
          y: 590,
          mask: path('M524 551 Q519 498 569 546 L579 550 L537 553Z'),
          fur: path('M545 598 Q515 509 536 523 Q577 543 601 565 L591 601 L580 606Z'),
        },
      ];
  const tail = path(
    night
      ? 'M567 767 Q589 742 653 750 Q695 745 743 735 L755 805 Q697 815 621 801 L560 797 L560 778Z'
      : 'M652 827 Q676 767 725 740 Q770 713 812 723 L819 810 L767 833 L672 845 L650 831Z',
  );
  const fringe = path(
    night
      ? 'M560 797 L562 775 Q584 747 640 751 L656 803Z'
      : 'M650 827 Q681 757 722 745 L735 840 L671 845 L651 834Z',
  );
  const underTail = path(
    night
      ? 'M561 789 L602 793 L644 798 L665 801 L656 805 L558 799Z'
      : 'M656 824 L691 829 L737 833 L731 840 L673 845 L650 832Z',
  );
  const shadow = paint('#08142b');
  const lid = paint('#bd5e1b');
  lid.setShader(
    Skia.Shader.MakeLinearGradient(
      Skia.Point(535, 636),
      Skia.Point(554, 640),
      ['#85400a', '#b45710', '#cf691a'].map((c) => Skia.Color(c)),
      null,
      TileMode.Clamp,
    ),
  );
  const eye = path('M532 629 Q544 624 561 630 L555 635 Q548 648 534 648 L535 639Z');
  const irisMask = path('M538 632 L552 632 Q549 643 539 642Z');
  function patch(c: SkCanvas, mask: SkPath, img = art) {
    c.save();
    c.clipPath(mask, ClipOp.Intersect, true);
    c.drawImageRectOptions(img, region, region, FilterMode.Linear, MipmapMode.None, texture);
    c.restore();
  }
  function eyes(c: SkCanvas, amount: number, gaze: number) {
    if (!night && Math.abs(gaze) > 0.001) {
      c.save();
      c.clipPath(irisMask, ClipOp.Intersect, true);
      c.translate(-1.65 * Math.abs(gaze), 1.85 * gaze);
      c.drawImageRectOptions(art, region, region, FilterMode.Linear, MipmapMode.None, texture);
      c.restore();
    }
    if (amount < 0.001) return;
    if (night) {
      // A narrow, moonlit opening. The second eyelid follows the sleeping head's tilt.
      for (const [x, y, angle, w] of [
        [617, 720, -6, 13],
        [657, 701, -55, 11],
      ]) {
        c.save();
        c.translate(x, y);
        c.rotate(angle, 0, 0);
        const h = amount * 2.85;
        c.clipPath(
          path(`M-${w} 1 Q-3 ${-3 - h * 1.6} ${w} 0 Q0 ${h - 2} -${w} 1Z`),
          ClipOp.Intersect,
          true,
        );
        c.drawCircle(0, 0, 16, lash);
        c.drawCircle(-1, 0, 5, iris);
        c.drawCircle(-2, -1.5, 3.1, lash);
        c.drawCircle(-4, -1.6, 0.84, glint);
        c.restore();
      }
      return;
    }
    const h = amount * 13;
    c.save();
    c.clipPath(eye, ClipOp.Intersect, true);
    if (amount > 0.7) {
      lid.setAlphaf(Math.min(1, (amount - 0.7) * 5));
      c.drawPath(eye, lid);
      lid.setAlphaf(1);
    }
    c.drawPath(path(`M532 623 H562 V630 Q543 ${624 + h * 1.52} 534 ${630 + h * 0.78}Z`), lid);
    c.drawPath(
      path(`M534 ${646 - 6 * amount} Q547 ${646 - 4 * amount} 556 631 L560 650 H531Z`),
      lid,
    );
    // Let the short guard hairs above the eye follow the descending lid.
    c.clipPath(
      path(`M532 624 H561 V630 Q544 ${625 + h * 1.45} 534 ${630 + h * 0.68}Z`),
      ClipOp.Intersect,
      true,
    );
    texture.setAlphaf(0.54 * amount);
    c.translate(0, 17);
    c.drawImageRectOptions(art, region, region, FilterMode.Linear, MipmapMode.None, texture);
    texture.setAlphaf(1);
    c.restore();
    lash.setAlphaf(Math.min(0.92, amount * 4));
    c.drawPath(
      path(
        `M535 ${631 + h * 0.67} Q544 ${626 + h * 1.4} 558 ${630 + 3 * amount} Q545 ${631 + h * 1.4} 535 ${631 + h * 0.67}Z`,
      ),
      lash,
    );
  }
  return function draw(c: SkCanvas, p: FoxPose) {
    if (p.rise > 0.001) {
      // Rib cage lifts farther at the shoulder than at the anchored flank.
      c.save();
      const y = night ? 719 : 686;
      c.translate(0, y);
      c.scale(1, 1 + p.rise * (night ? 0.031 : 0.018));
      c.translate(0, -y);
      patch(c, back);
      c.restore();
      if (!night) {
        c.save();
        c.translate(-1.6 * p.rise, 0.45 * p.rise);
        patch(c, bib);
        c.restore();
      }
    }
    const movingHead = !night && (Math.abs(p.pitch) > 0.001 || p.reach > 0.001);
    if (movingHead && furBlend && cliffBlend) {
      const fade = Math.min(1, Math.abs(p.pitch) * 0.46 + p.reach * 0.35);
      cliffBlend.setAlphaf(fade);
      c.drawPath(behind, cliffBlend);
      c.save();
      c.translate(-p.reach, -0.17 * p.reach);
      c.rotate(p.pitch, 611, 616);
      furBlend.setAlphaf(1);
      c.drawPath(head, furBlend);
    }
    for (const [i, ear] of ears.entries()) {
      const angle = i ? p.right : p.left;
      if (Math.abs(angle) < 0.005) continue;
      texture.setAlphaf(Math.min(1, Math.abs(angle) * 1.6));
      patch(c, ear.mask, plate);
      c.save();
      c.rotate(angle, ear.x, ear.y);
      patch(c, ear.fur);
      c.restore();
      texture.setAlphaf(1);
    }
    eyes(c, p.lid, p.gaze);
    if (movingHead) c.restore();
    if (Math.abs(p.tail) + Math.abs(p.tip) > 0.001) {
      const x = night ? 742 : 808,
        y = night ? 772 : 774;
      texture.setAlphaf(Math.min(1, (Math.abs(p.tip) + Math.abs(p.tail)) * 2));
      patch(c, underTail, plate);
      if (night) {
        shadow.setAlphaf(0.87 * Math.max(0, p.tip));
        c.drawPath(underTail, shadow);
      }
      c.save();
      c.rotate(p.tail * (night ? 0.75 : 1.3), x, y);
      patch(c, tail);
      c.rotate(p.tip * (night ? 1.5 : 2.7), night ? 650 : 728, night ? 773 : 798);
      patch(c, fringe);
      c.restore();
      texture.setAlphaf(1);
    }
  };
}
