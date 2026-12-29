import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, AppState, Platform } from 'react-native';
import * as Battery from 'expo-battery';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  effectiveMotion,
  intensities,
  milestone,
  type Intensity,
  type Mode,
} from '../utils/motion';
import { summary } from '../utils/ecology';
import type { DrinkingState } from '../types';

type Preferences = { intensity: Intensity; eco: boolean };
type Options = Preferences & {
  mode: Mode;
  active: boolean;
  foreground: boolean;
  reduced: boolean;
  systemEco: boolean;
  change: (patch: Partial<Preferences>) => void;
};
const prefKey = 'oasis:motion';
const defaults: Preferences = { intensity: 'natural', eco: false };
const Motion = createContext<Options | null>(null);
export function useMotion() {
  const config = useContext(Motion);
  if (!config) throw Error('缺少动效配置');
  return config;
}

// Keep hardware preferences separate from the drinking snapshot and imported backups.
export function MotionProvider({ children }: React.PropsWithChildren) {
  const [pref, setPref] = useState(defaults);
  const current = useRef(defaults);
  const [reduced, setReduced] = useState(true);
  const [systemEco, setEco] = useState(false);
  const [focused, setFocused] = useState(true);
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    let live = true;
    void AsyncStorage.getItem(prefKey)
      .then((raw) => {
        if (!raw || !live || current.current !== defaults) return;
        const input = JSON.parse(raw);
        if (intensities.includes(input?.intensity) && typeof input.eco === 'boolean') {
          current.current = input;
          setPref(input);
        }
      })
      .catch(() => {});
    function refresh() {
      void AccessibilityInfo.isReduceMotionEnabled()
        .then((v) => live && setReduced(v))
        .catch(() => {});
      void Battery.isLowPowerModeEnabledAsync()
        .then((v) => live && setEco(v))
        .catch(() => {});
    }
    refresh();
    const a = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    const b = Battery.addLowPowerModeListener(({ lowPowerMode }) => setEco(lowPowerMode));
    const c = AppState.addEventListener('change', (s) => {
      setActive(s === 'active');
      if (s === 'active') refresh();
    });
    const blurred =
      Platform.OS === 'android' ? AppState.addEventListener('blur', () => setFocused(false)) : null;
    const focused =
      Platform.OS === 'android' ? AppState.addEventListener('focus', () => setFocused(true)) : null;
    return () => {
      live = false;
      a.remove();
      b.remove();
      c.remove();
      blurred?.remove();
      focused?.remove();
    };
  }, []);
  function change(patch: Partial<Preferences>) {
    const next = { ...current.current, ...patch };
    current.current = next;
    setPref(next);
    void AsyncStorage.setItem(prefKey, JSON.stringify(next)).catch(() =>
      Alert.alert('动效设置未保存', '本次使用仍然有效。'),
    );
  }
  const mode = effectiveMotion(pref.intensity, reduced, systemEco || pref.eco);
  return (
    <Motion.Provider
      value={{
        ...pref,
        mode,
        active: active && focused,
        foreground: active,
        reduced,
        systemEco,
        change,
      }}
    >
      {children}
    </Motion.Provider>
  );
}

export type Splash = { at: number; id: number; step: number };
// Only a successful quick drink calls this hook. Never infer a celebration from a
// render, an edited target or a restored snapshot. Serialize rapid taps independently.
export function useDrinkVisuals() {
  const [splash, setSplash] = useState<Splash>();
  const queue = useRef(Promise.resolve());
  const highs = useRef(new Map<string, number>());
  function saved(next: DrinkingState) {
    const today = next.days[next.date];
    const before = summary({ ...today, entries: today.entries.slice(0, -1) }).points;
    const after = summary(today).points;
    const key = 'oasis:celebration:' + next.world?.created + ':' + next.date;
    const at = Date.now();
    queue.current = queue.current.then(async () => {
      let high = highs.current.get(key);
      if (high === undefined) {
        high = Number(await AsyncStorage.getItem(key).catch(() => 4)) || 0;
        highs.current.set(key, high);
      }
      const step = milestone(before, after, high);
      setSplash({ at, id: next.nextId, step });
      if (step) {
        highs.current.set(key, step);
        await AsyncStorage.setItem(key, String(step)).catch(() => {});
      }
    });
  }
  return { splash, saved };
}
