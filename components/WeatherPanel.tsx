import React, { useEffect, useState, useRef } from 'react';
import { View, TextInput, Platform, PermissionsAndroid, Linking, Keyboard } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { useDrinkingData } from '../hooks/DrinkingProvider';
import { useEnvironment } from '../hooks/Environment';
import {
  phases,
  skies,
  modes,
  type Phase,
  type City,
  cityKey,
  validCity,
} from '../utils/environment';
import { localCities, parseCities, cityURL, requestWeather } from '../utils/weatherApi';
import { ActionButton, Label, ui, usePalette } from './UI';
import { Segments } from './motion/Segments';
import { ClimateView } from './ClimateView';

function Choose<T extends string>({
  items,
  current,
  select,
}: {
  items: Record<T, string>;
  current: T;
  select: (key: T) => void;
}) {
  const keys = Object.keys(items) as T[];
  if (keys.length <= 3)
    return (
      <Segments
        labels={keys.map((key) => items[key])}
        selected={keys.indexOf(current)}
        onChange={(i) => select(keys[i])}
      />
    );
  return (
    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
      {(Object.keys(items) as T[]).map((key) => (
        <ActionButton
          key={key}
          title={items[key]}
          style={{ flexGrow: 1, paddingHorizontal: 7 }}
          kind={key === current ? 'main' : 'soft'}
          onPress={() => select(key)}
        />
      ))}
    </View>
  );
}
function CitySettings() {
  const c = usePalette();
  const { prefs, weather, pending, failed, change, refresh } = useEnvironment();
  const [term, edit] = useState(''),
    [busy, working] = useState(false),
    [note, say] = useState('');
  const [results, show] = useState<City[]>([]);
  const req = useRef<AbortController | null>(null);
  function cancel() {
    req.current?.abort();
    req.current = null;
  }
  useEffect(() => cancel, []);
  function select(city: City) {
    cancel();
    working(false);
    edit('');
    show([]);
    say('');
    if (prefs.city && cityKey(prefs.city) === cityKey(city)) refresh();
    change({ city });
  }
  async function find(locate: boolean) {
    const q = term.trim();
    if (!locate && !q) return;
    Keyboard.dismiss();
    cancel();
    const request = new AbortController();
    req.current = request;
    const valid = () => req.current === request;
    const nearby = locate ? [] : localCities(q);
    working(true);
    say('');
    show(nearby);
    try {
      if (locate) {
        const service = requireOptionalNativeModule<{
          cityFix: () => Promise<{ lat: number; lon: number }>;
        }>('OasisLocation');
        if (!service) throw Error();
        const access = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        );
        if (!valid()) return;
        if (access !== PermissionsAndroid.RESULTS.GRANTED) {
          say('未获得大致位置权限，可以手动搜索城市。');
          return;
        }
        const fix = await service.cityFix();
        const city = { ...fix, name: '上次定位附近' };
        if (!validCity(city)) throw Error();
        if (valid()) select(city);
      } else {
        const list = parseCities(await requestWeather(cityURL(q), request));
        if (!valid()) return;
        const merged = Array.from(
          new Map([...nearby, ...list].map((item) => [cityKey(item), item])).values(),
        );
        show(merged);
        if (!merged.length) say('没有找到城市，试试去掉「市」或输入拼音。');
      }
    } catch {
      if (valid())
        say(
          locate
            ? '暂时无法定位，请开启手机定位或手动搜索。'
            : nearby.length
              ? '网络不可用，已列出本地匹配。'
              : '暂时无法搜索，请稍后再试。',
        );
    } finally {
      if (valid()) working(false);
    }
  }
  return (
    <>
      <Label bold>{prefs.city?.name ?? '先选择城市'}</Label>
      <Label muted>
        {pending
          ? '正在更新天气…'
          : weather
            ? (failed ? '更新失败，使用缓存 · ' : '上次更新 · ') +
              new Date(weather.at).toLocaleString('zh-CN')
            : failed
              ? '天气不可用，暂用自然模式。'
              : '未取得天气前，山水按自然模式变化。'}
      </Label>
      {prefs.city && <ActionButton title="更新天气" disabled={pending} onPress={refresh} />}
      <Label size={13} muted>
        搜索时发送城市名。选定后仅向天气服务发送城市坐标，约每半小时更新一次。
        {Platform.OS === 'android' ? '也可单次定位，坐标取整到小数点后一位，不在后台跟踪。' : ''}
      </Label>
      <View style={ui.row}>
        <TextInput
          value={term}
          onChangeText={(s) => {
            cancel();
            working(false);
            say('');
            edit(s);
            show([]);
          }}
          maxLength={48}
          placeholder="输入城市名"
          placeholderTextColor={c.sub}
          accessibilityLabel="城市名称"
          returnKeyType="search"
          onSubmitEditing={() => void find(false)}
          style={{
            flex: 1,
            backgroundColor: c.bg,
            color: c.ink,
            fontSize: 15,
            borderRadius: 14,
            minHeight: 46,
            paddingHorizontal: 13,
          }}
        />
        <ActionButton
          title={busy ? '查找中…' : '搜索'}
          disabled={busy || !term.trim()}
          onPress={() => void find(false)}
        />
      </View>
      {!!note && <Label muted>{note}</Label>}
      {results.map((city) => (
        <ActionButton key={cityKey(city)} title={city.name} onPress={() => select(city)} />
      ))}
      {Platform.OS === 'android' && (
        <ActionButton title="使用一次大致位置" disabled={busy} onPress={() => void find(true)} />
      )}
      <ActionButton
        title="天气 Open-Meteo · 城市 GeoNames ↗"
        kind="link"
        onPress={() =>
          void Linking.openURL('https://open-meteo.com/').catch(() => say('请访问 open-meteo.com'))
        }
      />
      <Label muted size={12}>
        数据采用 CC BY 4.0 许可，天气状况已转换为山水场景。
      </Label>
    </>
  );
}
export function WeatherPanel() {
  const { settings, dispatch } = useDrinkingData();
  const { prefs, scene, change, loaded } = useEnvironment();
  const [preview, open] = useState(false);
  const current = settings.lighting === 'auto' ? (prefs.twilight ?? 'auto') : settings.lighting;
  async function time(v: Phase | 'auto') {
    const twilight = v === 'dawn' || v === 'dusk' ? v : undefined;
    const lighting = v === 'dawn' || v === 'dusk' ? 'auto' : v;
    if (
      settings.lighting === lighting ||
      (await dispatch({ type: 'settings', patch: { lighting } }))
    )
      change({ twilight });
  }
  if (!loaded) return <Label muted>正在读取环境设置…</Label>;
  return (
    <>
      <View style={ui.row}>
        <View style={ui.flex}>
          <Label bold size={17}>
            {phases[scene.phase]} · {skies[scene.sky]}
          </Label>
          <Label muted size={12}>
            当前山水
          </Label>
        </View>
        <ActionButton title="预览场景" onPress={() => open(true)} />
      </View>
      <Label bold>时段</Label>
      <Choose items={{ auto: '自动', ...phases }} current={current} select={time} />
      {current === 'auto' && (
        <Label muted size={13}>
          {prefs.mode === 'real'
            ? '优先跟随所选城市的日出和日落。'
            : '按本地时间在清晨 5 点、早上 8 点、下午 5 点和晚上 7 点前后渐变。'}
        </Label>
      )}
      <Label bold>天气模式</Label>
      <Choose items={modes} current={prefs.mode} select={(mode) => change({ mode })} />
      {prefs.mode === 'natural' ? (
        <Label muted>晴天、阴天和小雨随时间自然交替。无需联网或定位。</Label>
      ) : prefs.mode === 'real' ? (
        <CitySettings />
      ) : (
        <Choose items={skies} current={prefs.sky} select={(sky) => change({ sky })} />
      )}
      {preview && <ClimateView controls close={() => open(false)} />}
    </>
  );
}
