import type { Mode } from './motion';

// All landmarks use coordinates in the original 899 × 1750 paintings.
type Part = 'left' | 'right' | 'head' | 'body' | 'tail';
type Action =
  'watch' | 'sniff' | 'blink' | 'twice' | 'stroke' | 'peek' | 'listen' | 'left' | 'right' | 'tail';
export type FoxPose = {
  rise: number;
  left: number;
  right: number;
  lid: number;
  tail: number;
  tip: number;
  gaze: number;
  pitch: number;
  reach: number;
};
export function foxPart(night: boolean, x: number, y: number): Part | undefined {
  const oval = (cx: number, cy: number, w: number, h: number) =>
    ((x - cx) / w) ** 2 + ((y - cy) / h) ** 2 <= 1;
  if (night) {
    if (oval(551, 680, 37, 27)) return 'left';
    if (oval(649, 627, 31, 41)) return 'right';
    if (oval(617, 706, 64, 62)) return 'head';
    if (oval(677, 777, 123, 40) || oval(592, 781, 36, 19)) return 'tail';
    if (oval(718, 694, 149, 104) || oval(699, 641, 73, 46)) return 'body';
  } else {
    if (oval(513, 558, 29, 34)) return 'left';
    if (oval(564, 559, 34, 42)) return 'right';
    if (oval(566, 616, 54, 62) || oval(535, 666, 37, 18)) return 'head';
    if (oval(750, 781, 95, 56) || oval(676, 814, 27, 24)) return 'tail';
    if (
      oval(631, 770, 24, 15) ||
      oval(656, 578, 71, 42) ||
      oval(683, 641, 113, 76) ||
      oval(797, 710, 64, 76) ||
      oval(660, 715, 46, 73)
    )
      return 'body';
  }
}
const smooth = (n: number) => {
  const p = Math.min(1, Math.max(0, n));
  return p * p * (3 - 2 * p);
};
function pulse(t: number, up: number, hold: number, down: number) {
  return smooth(t / up) * (1 - smooth((t - up - hold) / down));
}
export function createFox(night: boolean, mode: Mode, random = Math.random) {
  const ambient = mode === 'natural' || mode === 'soft';
  const range = (a: number, b: number) => a + (b - a) * random();
  const breathPeriod = () => (night ? range(3.5, 5.5) : range(2.5, 4));
  let breathAt = 0,
    period = breathPeriod();
  let blinkAt = night ? Infinity : range(5, 12),
    earAt = night ? range(20, 60) : range(9, 16),
    tailAt = night ? range(40, 120) : range(13, 22);
  let sniffAt = night ? Infinity : range(11, 19),
    glance = 0,
    blinkSpeed = 1,
    blinkDepth = 1,
    tracking = false;
  let action: Action | undefined,
    start = 0,
    end = 0,
    touchAfter = 0,
    listenAfter = 0,
    lightAfter = 12;
  let held: Part | undefined,
    contact = 0,
    stroked = false,
    canStroke = false,
    relaxAt = 0;
  let fading: FoxPose | undefined,
    fadeStart = 0;
  const strength = mode === 'soft' ? 0.63 : 1;
  function play(kind: Action, t: number, length: number) {
    action = kind;
    start = t;
    end = t + length;
  }
  function pose(t: number): FoxPose {
    const u = t - start;
    if (t >= breathAt + period) {
      breathAt = t;
      period = breathPeriod();
    }
    const p = (t - breathAt) / period;
    const rise = ambient ? strength * pulse(p, 0.42, 0.03, 0.55) : 0;
    let left = 0,
      right = 0,
      lid = 0,
      tail = 0,
      tip = 0,
      gaze = 0,
      pitch = 0,
      reach = 0;
    if (t < end)
      switch (action) {
        case 'blink':
        case 'twice': {
          const v = u * blinkSpeed;
          lid =
            blinkDepth * pulse(v, 0.089, 0.025, 0.174) +
            (action === 'twice' ? 0.85 * pulse(v - 0.39, 0.078, 0.018, 0.19) : 0);
          right = 1.75 * pulse(v - 0.026, 0.16, 0.025, 0.32);
          pitch = -0.7 * pulse(v, 0.146, 0.015, 0.32);
          break;
        }
        case 'watch': {
          // The ears orient first. Follow the insect's altitude with a damped gaze.
          const focus = pulse(u - 0.14, 0.54, 1.84, 1.1);
          left = 6 * pulse(u, 0.21, 0.52, 0.65);
          right = -4.4 * pulse(u - 0.12, 0.28, 0.28, 0.64);
          pitch = (3 + glance * 6.7) * focus;
          gaze = -0.98 * pulse(u - 0.08, 0.22, 2.25, 0.7);
          reach = 5.6 * pulse(u - 0.34, 0.6, 0.29, 0.79);
          lid = 0.85 * pulse(u - 2.84, 0.12, 0.04, 0.25);
          break;
        }
        case 'sniff': {
          const nose = pulse(u - 0.38, 0.16, 0.03, 0.22) + 0.78 * pulse(u - 0.86, 0.17, 0.04, 0.23);
          right = -4.9 * pulse(u, 0.16, 0.16, 0.61);
          left = 2.8 * pulse(u - 0.77, 0.19, 0.12, 0.34);
          reach = 5 * pulse(u, 0.46, 0.76, 0.78) + 2 * nose;
          pitch = 4.8 * pulse(u - 0.11, 0.39, 0.69, 0.83) + 1.6 * nose;
          lid = 0.76 * pulse(u - 1.35, 0.16, 0.06, 0.31);
          break;
        }
        case 'stroke': {
          // Limit the hold, even when the finger stays still indefinitely.
          const v = u - Math.max(0, Math.min(t, relaxAt) - start - 0.82);
          left = -4 * pulse(v, 0.39, 0.45, 0.72);
          right = 7 * pulse(v - 0.05, 0.42, 0.44, 0.68);
          pitch = 5.3 * pulse(v, 0.47, 0.4, 0.78);
          reach = 4 * pulse(v, 0.46, 0.42, 0.76);
          lid = 0.94 * pulse(v - 0.16, 0.37, 0.51, 0.67);
          break;
        }
        case 'peek':
          right = 4 * pulse(u, 0.16, 0.1, 0.43);
          lid = pulse(u - 0.34, 0.54, 0.28, 1.04);
          break;
        case 'listen':
          left = 3.7 * pulse(u, 0.22, 0.46, 0.48);
          gaze = pulse(u - 0.16, 0.27, 0.46, 0.47);
          pitch = -5.6 * pulse(u - 0.19, 0.33, 0.23, 0.6);
          reach = 3 * pulse(u - 0.13, 0.3, 0.28, 0.52);
          break;
        case 'left':
        case 'right': {
          const angle =
            (night ? 4.6 : 5.6) *
            (pulse(u, 0.115, 0.045, 0.31) - 0.19 * pulse(u - 0.4, 0.09, 0.015, 0.2));
          if (action === 'left') left = angle;
          else right = -angle;
          break;
        }
        case 'tail': {
          const flick = (v: number) =>
            pulse(v, 0.39, 0.055, 0.63) - 0.17 * pulse(v - 0.93, 0.23, 0.04, 0.38);
          tail = flick(u);
          tip = flick(u - 0.115);
          break;
        }
      }
    const mix = fading ? 1 - smooth((t - fadeStart) / 0.18) : 0;
    if (!mix) fading = undefined;
    const blend = (v: number, old = 0) => old * mix + v * strength * (1 - mix);
    return {
      rise,
      left: blend(left, fading?.left),
      right: blend(right, fading?.right),
      lid: lid * (1 - mix) + mix * (fading?.lid ?? 0),
      tail: blend(tail, fading?.tail),
      tip: blend(tip, fading?.tip),
      gaze: blend(gaze, fading?.gaze),
      pitch: blend(pitch, fading?.pitch),
      reach: blend(reach, fading?.reach),
    };
  }
  function interrupt(t: number) {
    if (t < end) {
      fading = pose(t);
      fadeStart = t;
    }
  }
  function tick(t: number, flight?: { attention: number; y: number }) {
    if (ambient) {
      const free = t >= end + 0.6 && !held;
      const close = !!flight && flight.attention > 0.08;
      if (!night && flight) {
        glance += (Math.max(0, Math.min(1, (654 - flight.y) / 87)) - glance) * 0.19;
        if (close && !tracking && free) play('watch', t, 3.66);
        tracking = close;
      }
      if (!night && t < end) return pose(t);
      if (t >= sniffAt) {
        sniffAt = t + range(24, 43);
        if (free) play('sniff', t, 2.08);
      } else if (t >= blinkAt) {
        blinkAt = t + range(5, 12);
        if (free) {
          blinkSpeed = range(0.76, 1.18);
          blinkDepth = random() < 0.23 ? 0.68 : 1;
          const twice = random() < 0.11;
          play(twice ? 'twice' : 'blink', t, (twice ? 0.69 : 0.52) / blinkSpeed);
        }
      } else if (t >= earAt) {
        earAt = t + (night ? range(20, 60) : range(14, 29));
        if (free && random() < (night ? 0.27 : 0.68))
          play(random() < 0.5 ? 'left' : 'right', t, 0.71);
      } else if (t >= tailAt) {
        tailAt = t + (night ? range(40, 120) : range(19, 34));
        if (free && random() < (night ? 0.14 : 0.85)) play('tail', t, 1.72);
      }
    }
    return pose(t);
  }
  function touch(part: Part, t: number) {
    held = part;
    contact = t;
    stroked = false;
    canStroke = t >= touchAfter && mode !== 'off';
    if (!canStroke) return false;
    interrupt(t);
    touchAfter = t + 1.45;
    if (part === 'tail') play('tail', t, 1.72);
    else if (part === 'left' || part === 'right') play(part, t, 0.71);
    else if (night && part === 'head' && random() < 0.27) {
      play('peek', t, 2.21);
      touchAfter = t + 2.6;
    } else play(part === 'body' ? 'right' : 'left', t, 0.71);
    return true;
  }
  function stroke(t: number, distance: number, part?: Part) {
    if (
      !held ||
      !canStroke ||
      stroked ||
      night ||
      !(held === 'head' || held === 'left' || held === 'right')
    )
      return;
    const dt = t - contact;
    if (!part || dt > 2.5 || (dt > 0.08 && distance / dt > 165)) {
      canStroke = false;
      return;
    }
    if (dt >= 0.23 && distance >= 9 && distance / dt <= 115 && part !== 'body' && part !== 'tail') {
      interrupt(t);
      stroked = true;
      relaxAt = t + 2.1;
      play('stroke', t, 3);
      touchAfter = t + 1.95;
    }
  }
  function water(t: number, x: number, y: number, drink = false) {
    if (
      mode === 'off' ||
      held ||
      night ||
      t < end ||
      t < listenAfter ||
      (!drink && Math.hypot(x - 210, y - 323) > 57)
    )
      return;
    listenAfter = t + range(6, 11);
    if (random() < (drink ? 0.67 : 0.76)) play('listen', t + 0.1, 1.37);
  }
  function light(t: number, left: boolean) {
    if (!ambient || !night || held || t < end || t < lightAfter) return;
    lightAfter = t + range(35, 68);
    if (random() < 0.42) play(left ? 'left' : 'right', t + 0.12, 0.71);
  }
  return {
    tick,
    touch,
    stroke,
    release: (t: number) => {
      if (stroked && action === 'stroke') {
        relaxAt = Math.min(t, relaxAt);
        end = start + 1.72 + Math.max(0, relaxAt - start - 0.82);
      }
      held = undefined;
    },
    water,
    light,
    active: (t: number) => t < end,
  };
}
