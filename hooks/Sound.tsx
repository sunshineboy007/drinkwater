import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname } from 'expo-router';
import { useEnvironment } from './Environment';
import { useDrinkingData } from './DrinkingProvider';
import { useMotion } from './Motion';
import type { Atmosphere } from '../utils/environment';
import {
  canHear,
  readSound,
  soundDefaults,
  soundMix,
  type Preferences,
  type Loop,
  type Mix,
} from '../utils/sound';

const files = {
  stream: require('../assets/audio/stream.wav'),
  falls: require('../assets/audio/falls.wav'),
  wind: require('../assets/audio/wind.wav'),
  rain: require('../assets/audio/rain.wav'),
  crickets: require('../assets/audio/crickets.wav'),
  thrush: require('../assets/audio/thrush.mp3'),
  birds: require('../assets/audio/birds.mp3'),
  drops: require('../assets/audio/drops.mp3'),
  cicada: require('../assets/audio/cicada.mp3'),
  ripple: require('../assets/audio/ripple.wav'),
  splash: require('../assets/audio/splash.wav'),
};
const key = 'oasis:sound:1';
type Effect = 'splash' | 'ripple';
type Clip = { player: AudioPlayer; timer: ReturnType<typeof setTimeout>; name: keyof typeof files };
type Channel = { player: AudioPlayer; level: number; target: number };
type SoundState = {
  prefs: Preferences;
  change: (x: Partial<Preferences>) => void;
  preview: boolean;
  listen: (value: boolean) => void;
  effect: (k: Effect) => void;
  setFull: (scene?: Atmosphere) => void;
  stopAt: number;
  timer: (minutes: number) => void;
  error: boolean;
};
const Sound = createContext<SoundState | null>(null);
export function useSound() {
  const value = useContext(Sound);
  if (!value) throw Error('未加载山间声音');
  return value;
}

// Keep native handles outside React. Only run the short fade clock while a gain is changing.
function createMixer(onError: () => void) {
  const loops = new Map<Loop, Channel>();
  const clips = new Map<'call' | 'effect', Clip>();
  let fade: ReturnType<typeof setInterval> | undefined;
  let last = 0;
  function release(player: AudioPlayer) {
    try {
      player.pause();
      player.remove();
    } catch {}
    try {
      player.release();
    } catch {}
  }
  function stopClip(id: 'call' | 'effect') {
    const clip = clips.get(id);
    if (clip) {
      clearTimeout(clip.timer);
      release(clip.player);
      clips.delete(id);
    }
  }
  function clip(id: 'call' | 'effect', name: keyof typeof files, volume: number) {
    if (!volume) return;
    if (id === 'effect' && Date.now() - last < 240) return;
    if (id === 'effect') last = Date.now();
    stopClip(id);
    try {
      const player = createAudioPlayer(files[name], { updateInterval: 2000 });
      clips.set(id, {
        name,
        player,
        timer: setTimeout(() => stopClip(id), id === 'call' ? 8600 : 1100),
      });
      player.volume = volume;
      player.play();
    } catch {
      stopClip(id);
      onError();
    }
  }
  function stop() {
    clearInterval(fade);
    fade = undefined;
    for (const { player } of loops.values()) release(player);
    loops.clear();
    stopClip('call');
    stopClip('effect');
  }
  function tick() {
    let changing = false;
    try {
      for (const [name, ch] of loops) {
        const d = ch.target - ch.level;
        if (Math.abs(d) < 0.003) ch.level = ch.target;
        else {
          ch.level += d * 0.18;
          changing = true;
        }
        if (!ch.level && !ch.target) {
          release(ch.player);
          loops.delete(name);
        } else ch.player.volume = ch.level;
      }
    } catch {
      stop();
      onError();
    }
    if (!changing) {
      clearInterval(fade);
      fade = undefined;
    }
  }
  function mix(m: Mix, eco: boolean) {
    if (!m.call || !m.gain || (clips.get('call')?.name === 'drops') !== (m.call === 'drops'))
      stopClip('call');
    else {
      const current = clips.get('call');
      if (current)
        current.player.volume = current.name === 'cicada' ? (m.gain * 0.33) / 0.78 : m.gain;
    }
    for (const [k, v] of loops) v.target = m.loops[k] ?? 0;
    try {
      for (const name of Object.keys(m.loops) as Loop[]) {
        if (loops.has(name)) continue;
        if (loops.size >= (eco ? 2 : 4)) {
          const old = [...loops].find(([, x]) => !x.target);
          if (old) {
            release(old[1].player);
            loops.delete(old[0]);
          }
        }
        const player = createAudioPlayer(files[name], { updateInterval: 3000 });
        loops.set(name, { player, level: 0, target: m.loops[name]! });
        player.loop = true;
        player.volume = 0;
        player.play();
      }
      if (!fade) fade = setInterval(tick, 65);
    } catch {
      stop();
      onError();
    }
  }
  return { clip, stopClip, mix, stop };
}

export function SoundProvider({ children }: React.PropsWithChildren) {
  const [prefs, setPrefs] = useState(soundDefaults);
  const [preview, listen] = useState(false);
  const [full, setFull] = useState<Atmosphere>();
  const [stopAt, setStop] = useState(0);
  const [error, fail] = useState(false);
  const [ready, enable] = useState(false);
  const path = usePathname(),
    motion = useMotion(),
    { scene } = useEnvironment(),
    { world, reading } = useDrinkingData();
  const writes = useRef(Promise.resolve()),
    latest = useRef(soundDefaults);
  const [mixer] = useState(() => createMixer(() => fail(true)));
  const active = motion.active && !!world && !reading;
  const test = preview && path === '/settings';
  const eco = motion.eco || motion.systemEco;
  const home = path === '/';
  const audible = canHear(prefs, active, home, !!full, test);
  const effects = active && prefs.effects && (home || !!full);
  const needsAudio = audible || effects;
  useEffect(() => {
    let live = true;
    void AsyncStorage.getItem(key)
      .then((raw) => {
        if (!live || latest.current !== soundDefaults) return;
        latest.current = readSound(raw);
        setPrefs(latest.current);
      })
      .catch(() => {});
    return () => {
      live = false;
      mixer.stop();
    };
  }, [mixer]);
  const change = useCallback((patch: Partial<Preferences>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setPrefs(next);
    fail(false);
    if (patch.enabled === false) {
      listen(false);
      setStop(0);
    }
    writes.current = writes.current
      .then(() => AsyncStorage.setItem(key, JSON.stringify(next)))
      .catch(() => Alert.alert('声音偏好未保存', '本次使用仍然有效。'));
  }, []);
  useEffect(() => {
    if (!preview) return;
    if (!active || path !== '/settings') {
      listen(false);
      return;
    }
    const id = setTimeout(() => listen(false), 10000);
    return () => clearTimeout(id);
  }, [preview, active, path]);
  useEffect(() => {
    if (!stopAt) return;
    const remaining = stopAt - Date.now();
    if (remaining <= 0) {
      change({ enabled: false });
      return;
    }
    const id = setTimeout(() => change({ enabled: false }), remaining);
    return () => clearTimeout(id);
  }, [stopAt, change, active]);
  useEffect(() => {
    if (!needsAudio) {
      mixer.stop();
      enable(false);
      return;
    }
    let alive = true;
    void setAudioModeAsync({
      playsInSilentMode: false,
      interruptionMode: 'mixWithOthers',
      shouldPlayInBackground: false,
      allowsRecording: false,
    })
      .then(() => {
        if (alive) {
          enable(true);
          fail(false);
        }
      })
      .catch(() => {
        if (alive) fail(true);
      });
    return () => {
      alive = false;
    };
  }, [needsAudio, mixer]);
  const air = full ?? scene;
  const params = useRef({ prefs, air, eco });
  useEffect(() => {
    params.current = { prefs, air, eco };
    if (!ready || !active) {
      mixer.stop();
      return;
    }
    if (!effects) mixer.stopClip('effect');
    if (!audible) {
      mixer.stopClip('call');
      mixer.mix({ loops: {}, gain: 0 }, eco);
    } else mixer.mix(soundMix(prefs, air, eco, 1), eco);
  }, [prefs, air, eco, ready, audible, active, effects, mixer]);
  const calls =
    audible &&
    ready &&
    !eco &&
    ((air.rain > 0.12 && prefs.rain > 0) ||
      (air.rain <= 0.12 && air.phase !== 'night' && prefs.wildlife > 0));
  useEffect(() => {
    if (!calls) return;
    let id: ReturnType<typeof setTimeout>;
    function sing() {
      const x = params.current,
        m = soundMix(x.prefs, x.air, x.eco);
      if (m.call && m.gain) mixer.clip('call', m.call, m.gain);
      id = setTimeout(sing, 24000 + Math.random() * 37000);
    }
    id = setTimeout(sing, test ? 650 : 3500 + Math.random() * 4500);
    return () => clearTimeout(id);
  }, [calls, air.phase, air.sky, mixer, test]);
  const effect = useCallback(
    (k: Effect) => {
      if (effects && ready) mixer.clip('effect', k, prefs.effectVolume / 100);
    },
    [effects, ready, mixer, prefs.effectVolume],
  );
  function timer(minutes: number) {
    setStop(minutes ? Date.now() + minutes * 60000 : 0);
    if (minutes) change({ enabled: true });
  }
  return (
    <Sound.Provider
      value={{ prefs, change, preview, listen, effect, setFull, stopAt, timer, error }}
    >
      {children}
    </Sound.Provider>
  );
}
