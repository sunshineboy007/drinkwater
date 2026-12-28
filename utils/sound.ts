import type { Atmosphere } from './environment';

export const soundDefaults = {
  enabled: false,
  fullOnly: false,
  volume: 35,
  water: 80,
  wind: 38,
  rain: 72,
  wildlife: 65,
  effects: false,
  effectVolume: 50,
};
export type Preferences = typeof soundDefaults;
export function readSound(raw: string | null): Preferences {
  const p = { ...soundDefaults };
  try {
    const parsed = JSON.parse(raw || 'null');
    for (const k of ['enabled', 'fullOnly', 'effects'] as const)
      if (typeof parsed?.[k] === 'boolean') p[k] = parsed[k];
    for (const k of ['volume', 'water', 'wind', 'rain', 'wildlife', 'effectVolume'] as const)
      if (Number.isFinite(parsed?.[k])) p[k] = Math.max(0, Math.min(100, Math.round(parsed[k])));
  } catch {}
  return p;
}
export type Loop = 'stream' | 'falls' | 'wind' | 'rain' | 'crickets';
export type Call = 'birds' | 'thrush' | 'cicada' | 'drops';
export type Mix = { loops: Partial<Record<Loop, number>>; call?: Call; gain: number };
export function soundMix(p: Preferences, s: Atmosphere, eco: boolean, random = Math.random()): Mix {
  const volume = p.volume / 10000;
  const rain = Math.min(1, Math.max(0, s.rain));
  const wet = rain > 0.12;
  const night = s.phase === 'night';
  const winds = 0.3 + Math.abs(s.wind) * 0.5 + s.cloud * 0.16;
  const loops: Mix['loops'] = {};
  const add = (k: Loop, g: number) => {
    if (g > 0 && Object.keys(loops).length < (eco ? 2 : 3)) loops[k] = Math.min(1, g * volume);
  };
  if (wet) add('rain', p.rain * (0.45 + 0.55 * rain));
  add('stream', p.water * (1 - rain * 0.62) * (night ? 0.72 : 1));
  if (night) add('crickets', p.wildlife * 0.62 * (1 - rain));
  if (!night || wet || Math.abs(s.wind) > 0.35) add('wind', p.wind * winds);
  if (night && !wet) add('falls', p.water * 0.24);
  const call = wet
    ? 'drops'
    : night
      ? undefined
      : s.phase === 'dawn'
        ? 'thrush'
        : s.phase === 'day' && random < 0.32
          ? 'cicada'
          : 'birds';
  return {
    loops,
    call: eco ? undefined : call,
    gain: volume * (wet ? p.rain : p.wildlife) * (call === 'cicada' ? 0.33 : 0.78),
  };
}
export function canHear(
  p: Preferences,
  active: boolean,
  home: boolean,
  full: boolean,
  preview: boolean,
) {
  return active && p.volume > 0 && (preview || (p.enabled && (full || (home && !p.fullOnly))));
}
