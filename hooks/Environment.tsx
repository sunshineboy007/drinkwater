import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useMotion } from './Motion';
import type { Lighting } from '../types';
import {
  mixWeather,
  restorePrefs,
  refreshMs,
  resolveEnvironment,
  usable,
  type Forecast,
  type Preferences,
  type Atmosphere,
} from '../utils/environment';
import { forecastURL, parseForecast, requestWeather } from '../utils/weatherApi';

const prefsKey = 'oasis:climate:1',
  cacheKey = 'oasis:forecast:1';
export function useClimate(lighting: Lighting) {
  const motion = useMotion();
  const animate = motion.active && motion.mode !== 'off' && motion.mode !== 'eco';
  const [prefs, setPrefs] = useState(() =>
    restorePrefs(null, Math.floor(Math.random() * 2147483647)),
  );
  const [loaded, setLoaded] = useState(false);
  const [cache, setCache] = useState<Forecast>();
  const [now, clock] = useState(Date.now);
  const [active, activate] = useState(AppState.currentState !== 'background');
  const [pending, loading] = useState(false),
    [failed, fail] = useState(false);
  const [retry, refresh] = useState(0);
  const serial = useRef(Promise.resolve());
  const lastAttempt = useRef({ key: '', at: 0, retry: -1 });
  useEffect(() => {
    let alive = true;
    Promise.all([AsyncStorage.getItem(prefsKey), AsyncStorage.getItem(cacheKey)])
      .then(([saved, raw]) => {
        if (!alive) return;
        setPrefs((p) => restorePrefs(saved, p.seed));
        if (raw)
          try {
            setCache(JSON.parse(raw));
          } catch {
            /* invalid forecasts are optional */
          }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoaded(true);
      });
    const listener = AppState.addEventListener('change', (s) => {
      activate(s === 'active');
      if (s === 'active') clock(Date.now());
    });
    return () => {
      alive = false;
      listener.remove();
    };
  }, []);
  useEffect(() => {
    if (!loaded) return;
    serial.current = serial.current
      .then(() => AsyncStorage.setItem(prefsKey, JSON.stringify(prefs)))
      .catch(() => Alert.alert('环境偏好未保存', '本次设置仍然有效。'));
  }, [prefs, loaded]);
  const change = useCallback((patch: Partial<Preferences>) => {
    setPrefs((old) => ({ ...old, ...patch }));
    clock(Date.now());
  }, []);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => clock(Date.now()), Math.max(300, 60040 - (Date.now() % 60000)));
    return () => clearTimeout(timer);
  }, [active, now]);
  const city = prefs.city;
  const current = prefs.mode === 'real' && usable(cache, city, now) ? cache : undefined;
  const key = city ? city.lat + ',' + city.lon : '';
  const needs = !!(
    active &&
    loaded &&
    prefs.mode === 'real' &&
    city &&
    (!current || now - current.at >= refreshMs)
  );
  useEffect(() => {
    if (!active || !loaded || prefs.mode !== 'real' || !city) {
      loading(false);
      fail(false);
      return;
    }
    const last = lastAttempt.current;
    const force = last.retry !== retry && retry > 0;
    if (!force && (!needs || (last.key === key && now >= last.at && now - last.at < 5 * 60000)))
      return;
    const controller = new AbortController();
    let alive = true,
      finished = false;
    lastAttempt.current = { key, at: now, retry };
    loading(true);
    fail(false);
    requestWeather(forecastURL(city), controller)
      .then((data) => {
        if (!alive) return;
        const at = Date.now(),
          fresh = parseForecast(data, city, at);
        setCache(fresh);
        clock(at);
        void AsyncStorage.setItem(cacheKey, JSON.stringify(fresh)).catch(() => {});
      })
      .catch(() => {
        if (alive) fail(true);
      })
      .finally(() => {
        finished = true;
        if (alive) loading(false);
      });
    return () => {
      alive = false;
      controller.abort();
      if (!finished) {
        lastAttempt.current = { key: '', at: 0, retry: -1 };
        loading(false);
      }
    };
  }, [active, loaded, prefs.mode, key, needs, retry, Math.floor(now / 300000)]);
  const target = useMemo(
    () => resolveEnvironment(prefs, lighting, now, current),
    [prefs, lighting, now, current],
  );
  // Blend cloud and precipitation changes only while visible. No persistent animation timer.
  const [scene, setScene] = useState<Atmosphere>(() =>
    resolveEnvironment({ mode: 'free', sky: 'clear', seed: 0 }, lighting, now),
  );
  const displayed = useRef(scene);
  const hydrated = useRef(false);
  useEffect(() => {
    const start = displayed.current;
    const publish = (value: Atmosphere) => {
      displayed.current = value;
      setScene(value);
    };
    if (!loaded) return;
    if (!hydrated.current) {
      hydrated.current = true;
      publish(target);
      return;
    }
    if (
      !animate ||
      !active ||
      start.phase !== target.phase ||
      Math.abs(start.cloud - target.cloud) + Math.abs(start.rain - target.rain) < 0.08
    ) {
      publish(target);
      return;
    }
    let i = 0;
    const timer = setInterval(() => {
      i++;
      publish({ ...target, ...mixWeather(start, target, i / 12) });
      if (i >= 12) clearInterval(timer);
    }, 150);
    return () => clearInterval(timer);
  }, [target, active, loaded, animate]);
  return {
    scene,
    prefs,
    change,
    loaded,
    weather: current,
    pending,
    failed,
    refresh: () => {
      clock(Date.now());
      refresh((i) => i + 1);
    },
  };
}
export const Environment = createContext<ReturnType<typeof useClimate> | null>(null);
export function useEnvironment() {
  const data = useContext(Environment);
  if (!data) throw Error('缺少环境设置');
  return data;
}
