import { useSound } from '../hooks/Sound';
import React, { useState, useEffect } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
  Text,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useMotion } from '../hooks/Motion';
import { useEnvironment } from '../hooks/Environment';
import { fixedScene, phases, skies, type Atmosphere } from '../utils/environment';
import { Pond } from './Lagoon';
import SceneMotion from './SceneMotion';
import { useDrinkingData } from '../hooks/DrinkingProvider';
import { growth } from '../utils/ecology';
import Svg, { Path } from 'react-native-svg';

export function WeatherLight({ scene, still }: { scene: Atmosphere; still: boolean }) {
  const dark = scene.phase === 'night';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {scene.cloud > 0 && (
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: dark ? '#01172f' : '#0e2843',
              opacity: scene.cloud * 0.112 + scene.rain * 0.1,
            },
          ]}
        />
      )}
      {still && scene.rain > 0.08 && (
        <Svg width="100%" height="100%" viewBox="0 0 360 780" preserveAspectRatio="none">
          <Path
            d={Array.from(
              { length: 68 },
              (_, i) =>
                'M' +
                ((i * 79) % 360) +
                ' ' +
                (70 + ((i * 163) % 412)) +
                'l' +
                scene.wind * 3 +
                ' ' +
                (6 + (i % 9)),
            ).join(' ')}
            stroke="#e0f5ff"
            opacity={scene.rain * 0.34}
            strokeWidth={0.76}
          />
        </Svg>
      )}
    </View>
  );
}
export function ClimateView({
  close,
  controls = false,
}: {
  close: () => void;
  controls?: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();
  const { scene } = useEnvironment();
  const { touch, peak } = useDrinkingData();
  const motion = useMotion(),
    playing = Platform.OS !== 'web' && motion.active && motion.mode !== 'off';
  const [draft, set] = useState<Atmosphere>();
  const [open, toggle] = useState(controls);
  const air = draft ?? scene;
  const { setFull, prefs, change, timer, stopAt } = useSound();
  useEffect(() => {
    setFull(air);
  }, [air, setFull]);
  useEffect(() => () => setFull(undefined), [setFull]);
  const { stage } = growth(peak);
  function choices<T extends string>(items: Record<T, string>, value: T, choose: (v: T) => void) {
    return (
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {(Object.keys(items) as T[]).map((k) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityState={{ selected: value === k }}
            onPress={() => choose(k)}
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 44,
              borderRadius: 15,
              backgroundColor: k === value ? '#a7eee0' : '#ffffff10',
            }}
          >
            <Text style={{ color: k === value ? '#092e38' : 'white', fontSize: 14 }}>
              {items[k]}
            </Text>
          </Pressable>
        ))}
      </View>
    );
  }
  return (
    <Modal
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#092436' }}>
        <Pond
          width={width}
          height={height}
          stage={stage}
          scene={air}
          animateDay={playing && motion.mode !== 'eco'}
        />
        {playing ? (
          <SceneMotion
            width={width}
            height={height}
            stage={stage}
            climate={air}
            mode={motion.mode}
            night={air.phase === 'night'}
            startY={height * 0.8}
            exit={close}
            pet={touch}
          />
        ) : (
          <Pressable style={StyleSheet.absoluteFill} onPress={close} />
        )}
        <WeatherLight scene={air} still={!playing || motion.mode === 'eco'} />
        <View
          style={{ position: 'absolute', top: top + 6, right: 12, flexDirection: 'row', gap: 8 }}
        >
          <Pressable
            style={styles.icon}
            accessibilityRole="button"
            accessibilityLabel="预览时段与天气"
            onPress={() => toggle(!open)}
          >
            <Ionicons name="partly-sunny-outline" size={23} color="white" />
          </Pressable>
          <Pressable
            style={styles.icon}
            accessibilityRole="button"
            accessibilityLabel="退出全屏"
            onPress={close}
          >
            <Ionicons name="contract-outline" size={23} color="white" />
          </Pressable>
        </View>
        {open && (
          <View
            style={{
              position: 'absolute',
              left: 16,
              right: 16,
              bottom: bottom + 16,
              alignSelf: 'center',
              backgroundColor: '#071E1AEF',
              borderRadius: 24,
              padding: 12,
              gap: 8,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 6,
              }}
            >
              <Text style={{ color: '#daeee9', fontSize: 13 }}>临时预览 · 退出后恢复</Text>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => set(undefined)}>
                <Text style={{ color: '#a7eee0', padding: 5 }}>当前场景</Text>
              </Pressable>
            </View>
            {choices(phases, air.phase, (v) => set(fixedScene(v, air.sky)))}
            {choices(skies, air.sky, (v) => set(fixedScene(air.phase, v)))}
            <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: prefs.enabled }}
                onPress={() => change({ enabled: !prefs.enabled })}
                style={{ padding: 9 }}
              >
                <Text style={{ color: '#fff' }}>山间声音 · {prefs.enabled ? '开' : '关'}</Text>
              </Pressable>
              {([15, 30, 60] as const).map((m) => (
                <Pressable
                  key={m}
                  style={{ flex: 1, paddingVertical: 12 }}
                  accessibilityRole="button"
                  accessibilityLabel={m + ' 分钟后关闭声音'}
                  onPress={() => timer(m)}
                >
                  <Text style={{ color: '#c4ebc9', textAlign: 'center' }}>{m} 分</Text>
                </Pressable>
              ))}
            </View>
            {!!stopAt && (
              <Pressable accessibilityRole="button" onPress={() => timer(0)}>
                <Text style={{ textAlign: 'center', color: '#ffe9ae', padding: 6 }}>
                  {new Date(stopAt).toTimeString().slice(0, 5)} 关闭声音 · 取消定时
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </GestureHandlerRootView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  icon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#08203582',
  },
});
