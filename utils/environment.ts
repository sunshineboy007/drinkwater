import type { Lighting } from '../types';

export const phases = { dawn: '清晨', day: '白天', dusk: '黄昏', night: '夜晚' };
export const skies = { clear: '晴天', cloud: '阴天', rain: '小雨' };
export const modes = { natural: '自然模拟', real: '现实天气', free: '自由模式' };
export type Phase = keyof typeof phases;
export type Sky = keyof typeof skies;
export type City = { name: string; lat: number; lon: number };
export type Preferences = {
  mode: keyof typeof modes;
  sky: Sky;
  twilight?: 'dawn' | 'dusk';
  city?: City;
  seed: number;
};
export type Conditions = { sky: Sky; cloud: number; rain: number; wind: number };
export type Forecast = Conditions & {
  key: string;
  at: number;
  zone: string;
  sun: { date: string; rise: number; set: number }[];
};
export type Atmosphere = Conditions & { from: Phase; to: Phase; mix: number; phase: Phase };
export const refreshMs = 30 * 60000,
  expireMs = 6 * 3600000;
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
export const cityKey = (city: City) => city.lat + ',' + city.lon;
export function validCity(city?: City): city is City {
  return (
    !!city &&
    typeof city.name === 'string' &&
    !!city.name.trim() &&
    city.name.length <= 100 &&
    Number.isFinite(city.lat) &&
    Math.abs(city.lat) <= 90 &&
    Number.isFinite(city.lon) &&
    Math.abs(city.lon) <= 180
  );
}
export function restorePrefs(raw: string | null, seed: number): Preferences {
  const fallback: Preferences = { mode: 'natural', sky: 'clear', seed };
  try {
    const p = JSON.parse(raw || 'null');
    if (!p) return fallback;
    return {
      mode: Object.keys(modes).includes(p.mode) ? p.mode : 'natural',
      sky: Object.keys(skies).includes(p.sky) ? p.sky : 'clear',
      seed: Number.isSafeInteger(p.seed) ? p.seed : seed,
      twilight: p.twilight === 'dawn' || p.twilight === 'dusk' ? p.twilight : undefined,
      city: validCity(p.city) ? p.city : undefined,
    };
  } catch {
    return fallback;
  }
}
export function conditions(sky: Sky): Conditions {
  return {
    sky,
    cloud: sky === 'clear' ? 0 : sky === 'cloud' ? 0.86 : 1,
    rain: sky === 'rain' ? 0.76 : 0,
    wind: sky === 'rain' ? 0.38 : 0.12,
  };
}
export function mixWeather(a: Conditions, b: Conditions, x: number): Conditions {
  const lerp = (v: number, w: number) => (x >= 1 ? w : x <= 0 ? v : v + (w - v) * x);
  return {
    sky: x < 0.5 ? a.sky : b.sky,
    cloud: lerp(a.cloud, b.cloud),
    rain: lerp(a.rain, b.rain),
    wind: lerp(a.wind, b.wind),
  };
}
// Deterministic three-hour blocks. A common random draw periodically brings
// every prior state to cloud cover, allowing a bounded replay after a long gap.
function sample(seed: number, n: number) {
  let x = Math.imul(n ^ seed, 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
function block(seed: number, index: number): Conditions {
  let sky: Sky = 'cloud';
  for (let i = index - 48; i <= index; i++) {
    const r = sample(seed, i);
    if (r < 0.25) sky = 'cloud';
    else if (sky === 'clear') sky = r < 0.35 ? 'cloud' : 'clear';
    else if (sky === 'rain') sky = r < 0.6 ? 'cloud' : r < 0.7 ? 'clear' : 'rain';
    else sky = r < 0.3 ? 'cloud' : r < 0.65 ? 'clear' : 'rain';
  }
  const out = conditions(sky);
  out.wind = sample(seed + 13, index) * 1.4 - 0.7;
  if (out.rain) out.rain = 0.48 + 0.47 * sample(seed + 72, index);
  return out;
}
export function natural(now: number, seed: number) {
  const n = now / 10800000,
    i = Math.floor(n);
  return mixWeather(block(seed, i - 1), block(seed, i), smooth((n - i) * 18));
}
export function weatherCode(
  code: number,
  cover: number,
  precip: number,
  speed: number,
  direction: number,
): Conditions {
  const rain = (code >= 50 && code <= 69) || (code >= 80 && code <= 82) || code >= 95;
  const cloud = rain || code >= 3 ? Math.max(0.74, cover / 100) : Math.min(0.53, cover * 0.006);
  return {
    sky: rain ? 'rain' : code >= 3 ? 'cloud' : 'clear',
    cloud: clamp(cloud),
    rain: rain ? 0.45 + 0.55 * clamp(precip / 2) : 0,
    wind: -Math.sin((direction * Math.PI) / 180) * clamp(speed / 35),
  };
}
export function clockAt(now: number, zone?: string) {
  const d = new Date(now);
  if (zone)
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(d);
      const value = (k: string) => parts.find((p) => p.type === k)!.value;
      return {
        date: value('year') + '-' + value('month') + '-' + value('day'),
        minute: (Number(value('hour')) % 24) * 60 + Number(value('minute')),
      };
    } catch {
      /* device clock below */
    }
  return { date: '', minute: d.getHours() * 60 + d.getMinutes() };
}
export function daylight(
  minute: number,
  fixed: Phase | 'auto',
  sun?: { rise: number; set: number },
): Pick<Atmosphere, 'phase' | 'from' | 'to' | 'mix'> {
  const still = (p: Phase) => ({ phase: p, from: p, to: p, mix: 0 });
  if (fixed !== 'auto') return still(fixed);
  const ticks =
    sun && sun.rise >= 45 && sun.set <= 1379 && sun.set - sun.rise >= 240
      ? [sun.rise - 35, sun.rise + 90, sun.set - 65, sun.set + 45]
      : [300, 480, 1020, 1140];
  const order: Phase[] = ['night', 'dawn', 'day', 'dusk', 'night'];
  for (let i = 0; i < 4; i++) {
    const delta = minute - ticks[i];
    if (delta <= -15) return still(order[i]);
    if (delta < 15)
      return {
        phase: order[delta < 0 ? i : i + 1],
        from: order[i],
        to: order[i + 1],
        mix: smooth((delta + 15) / 30),
      };
  }
  return still('night');
}
export function fixedScene(phase: Phase, sky: Sky): Atmosphere {
  return { ...conditions(sky), ...daylight(0, phase) };
}
export function usable(
  cache: Forecast | undefined,
  city: City | undefined,
  now: number,
): cache is Forecast {
  return (
    !!city &&
    !!cache &&
    Number.isFinite(cache.at) &&
    !!cache.zone &&
    cache.key === cityKey(city) &&
    now >= cache.at &&
    now - cache.at < expireMs &&
    typeof cache.zone === 'string' &&
    Array.isArray(cache.sun) &&
    cache.sun.every(
      (s) => s && typeof s.date === 'string' && Number.isFinite(s.rise) && Number.isFinite(s.set),
    ) &&
    Object.keys(skies).includes(cache.sky) &&
    [cache.cloud, cache.rain, cache.wind].every(Number.isFinite) &&
    Math.abs(cache.wind) <= 1 &&
    clamp(cache.cloud) === cache.cloud &&
    clamp(cache.rain) === cache.rain
  );
}
export function resolveEnvironment(
  p: Preferences,
  lighting: Lighting,
  now: number,
  cache?: Forecast,
): Atmosphere {
  const real = p.mode === 'real' && usable(cache, p.city, now) ? cache : undefined;
  const weather = p.mode === 'free' ? conditions(p.sky) : (real ?? natural(now, p.seed));
  const time = clockAt(now, real?.zone);
  const light = daylight(
    time.minute,
    lighting === 'auto' ? (p.twilight ?? 'auto') : lighting,
    real?.sun.find((s) => s.date === time.date),
  );
  return {
    ...light,
    sky: weather.sky,
    rain: weather.rain,
    cloud: weather.cloud,
    wind: weather.wind,
  };
}
