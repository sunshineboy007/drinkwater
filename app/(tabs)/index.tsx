import { useSound } from '../../hooks/Sound';
import { useCallback, useContext, useState, useEffect } from 'react';
import { ClimateControls, WeatherLight, useClimatePreview } from '../../components/ClimateView';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { FloatingPanel } from '../../components/motion/FloatingPanel';
import { glide, useTransition } from '../../components/motion/PageTransition';
import { PressFeedback } from '../../components/motion/PressFeedback';
import { useDrinkVisuals, useMotion } from '../../hooks/Motion';
import SceneMotion from '../../components/SceneMotion';
import {
  Platform,
  BackHandler,
  Pressable,
  StyleSheet,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDrinkingData } from '../../hooks/DrinkingProvider';
import { companionDays, growth, summary, vitality } from '../../utils/ecology';
import { ActionButton, Label, ui, usePalette } from '../../components/UI';
import { Editor, Records } from '../../components/Records';
import { MenuButton, DrawerVisible, useDrawerLock } from '../../components/SideMenu';
import { Envelope } from '../../components/Postcards';
import { unreadLetter } from '../../utils/postcards';
import { Cups } from '../../components/Cups';
import { GlassDrop } from '../../components/GlassDrop';
import { artFrame, Pond, Portrait, Shade } from '../../components/Lagoon';

type Panel = 'more' | 'custom' | 'scene' | 'partner' | 'records';
export default function HomeScreen() {
  const state = useDrinkingData();
  const motion = useMotion();
  const transition = useTransition();
  const { splash, saved } = useDrinkVisuals();
  const { effect } = useSound();
  useEffect(() => {
    if (!splash || Date.now() - splash.at >= 650) return;
    const t = setTimeout(() => effect('splash'), Math.max(0, splash.at + 650 - Date.now()));
    return () => clearTimeout(t);
  }, [splash, effect]);
  const drawer = useContext(DrawerVisible);
  const home = usePathname() === '/';
  const { date, world, settings, days, night, touch, dispatch } = state;
  const c = usePalette();
  const router = useRouter();
  const { reading, readLetter } = state;
  const [panel, show] = useState<Panel>();
  const full = home && panel === 'scene';
  const close = useCallback(() => show(undefined), []);
  const { air: scene, set } = useClimatePreview(full);
  const chrome = useSharedValue(1);
  useDrawerLock(full);
  useEffect(() => {
    chrome.value = transition.quiet
      ? withTiming(full ? 0 : 1, { duration: transition.quiet, easing: glide })
      : full
        ? 0
        : 1;
  }, [chrome, full, transition.quiet]);
  const veil = useAnimatedStyle(() => ({ opacity: chrome.value }));
  useEffect(() => {
    if (!home) close();
    if (!full || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [home, close, full]);
  const [layout, setLayout] = useState<{ width: number; height: number }>();
  const window = useWindowDimensions();
  const { width, height } = layout ?? window;
  const insets = useSafeAreaInsets();
  if (!world) return null;
  const incoming = Platform.OS === 'web' ? undefined : unreadLetter(state);
  const day = days[date];
  const { ml, met, points } = summary(day);
  const { stage, label, next } = growth(state.peak);
  const cup = settings.mlPerCup;
  const half = Math.max(1, Math.round(cup / 2)),
    large = Math.round(cup * 1.5);
  const undo =
    day.entries.length > 0 || !!(day.legacy?.cups && day.legacy.dailyGoal && day.legacy.mlPerCup);
  const age = '相伴第 ' + companionDays(world.created, date) + ' 天';
  const bottom = insets.bottom + Math.max(12, height * 0.035);
  const size = Math.min(width * 0.59, (height - bottom - insets.top) * 0.335, 328);
  const side = Math.max(0, Math.min(width * 0.13, (width - size * 0.5 - 136) / 2));
  const frame = artFrame(width, height);
  const playing =
    Platform.OS !== 'web' && !reading && home && !drawer && motion.active && motion.mode !== 'off';
  const startY = height - bottom - Math.min(height * 0.016, 18) - (size * 200) / 260;
  const live = playing && (!panel || full);
  const more = () => show('more');
  const pet = () => {
    touch();
    show('partner');
  };
  async function quick(ml?: number, dismiss?: () => void) {
    const next = await dispatch({ type: 'drink', ml });
    if (next) {
      saved(next);
      dismiss?.();
    }
  }
  return (
    <View
      style={styles.screen}
      onLayout={({ nativeEvent: { layout: l } }) => {
        if (l.width > 0 && l.height > 0 && (l.width !== width || l.height !== height))
          setLayout({ width: l.width, height: l.height });
      }}
    >
      <Pond
        scene={scene}
        width={width}
        height={height}
        stage={stage}
        animateDay={live && motion.mode !== 'eco'}
      />
      <Animated.View style={[StyleSheet.absoluteFill, veil]} pointerEvents="none">
        <Shade night={night} />
      </Animated.View>
      {live && (
        <SceneMotion
          climate={scene}
          width={width}
          height={height}
          mode={motion.mode}
          night={scene.phase === 'night'}
          exit={full ? close : undefined}
          pet={full ? touch : undefined}
          stage={stage}
          startY={startY}
          splash={splash}
        />
      )}
      <WeatherLight scene={scene} still={!live || motion.mode === 'eco'} />
      {full && !live && <Pressable style={StyleSheet.absoluteFill} onPress={close} />}
      <Animated.View
        style={[StyleSheet.absoluteFill, veil]}
        pointerEvents={full ? 'none' : 'box-none'}
        accessibilityElementsHidden={full}
        importantForAccessibility={full ? 'no-hide-descendants' : 'auto'}
      >
        <View
          style={[
            styles.header,
            { top: insets.top + 8, paddingLeft: width * 0.025, paddingRight: width * 0.025 },
          ]}
        >
          <MenuButton />
          <PressFeedback
            accessibilityRole="button"
            accessibilityLabel={'我的山水，' + age + '，' + label + '，查看伙伴和生命力'}
            onPress={() => show('partner')}
            style={styles.title}
          >
            <Text
              maxFontSizeMultiplier={1.25}
              style={[styles.white, { fontSize: Math.min(32, width * 0.07), fontWeight: '800' }]}
            >
              我的山水
            </Text>
            <Text
              maxFontSizeMultiplier={1.2}
              style={[styles.white, { fontSize: Math.min(19, width * 0.042), fontWeight: '600' }]}
            >
              {age}
            </Text>
          </PressFeedback>
          <PressFeedback
            accessibilityRole="button"
            accessibilityLabel="提醒设置"
            onPress={() =>
              router.navigate({ pathname: '/settings', params: { section: 'reminder' } })
            }
            style={styles.icon}
          >
            <Ionicons
              name={
                settings.reminderEnabled && !state.notifications.issue
                  ? 'notifications-outline'
                  : 'notifications-off-outline'
              }
              size={26}
              color="white"
              style={styles.white}
            />
          </PressFeedback>
        </View>
        <Pressable
          onPress={pet}
          accessibilityLabel={'轻触伙伴' + world.name}
          accessibilityRole="button"
          style={{
            position: 'absolute',
            left: frame.left + frame.width * 0.56,
            top: frame.top + frame.height * (night ? 0.335 : 0.3),
            width: frame.width * 0.42,
            height: frame.height * (night ? 0.14 : 0.184),
          }}
        />
        {incoming && (!panel || full) && !reading && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={'拆开' + incoming.scene.name + '的山间来信'}
            onPress={() => {
              touch();
              readLetter({ week: incoming.week, fromHome: true });
            }}
            style={({ pressed }) => ({
              position: 'absolute',
              left: Math.min(width - 58, frame.left + frame.width * 0.71),
              top: Math.max(insets.top + 86, frame.top + frame.height * 0.451 - 17),
              width: 54,
              height: 50,
              alignItems: 'center',
              justifyContent: 'center',
              transform: [{ rotate: '-8deg' }, { scale: pressed ? 0.91 : 1 }],
            })}
          >
            <Envelope width={43} />
          </Pressable>
        )}
        <View
          pointerEvents="box-none"
          style={[styles.controls, { bottom: bottom + Math.min(height * 0.016, 18) }]}
        >
          <PressFeedback
            onPress={() => show('scene')}
            accessibilityRole="button"
            accessibilityLabel="全屏欣赏山水，进入静境"
            style={[
              styles.icon,
              {
                alignSelf: 'flex-end',
                marginRight: width * 0.025,
                marginBottom: height < 640 ? -10 : 0,
              },
            ]}
          >
            <Ionicons name="scan-outline" color="white" size={24} style={styles.white} />
          </PressFeedback>
          <PressFeedback
            accessibilityRole="button"
            accessibilityLabel={`今日饮水 ${ml} 毫升，目标 ${day.goalMl} 毫升，查看记录`}
            accessibilityLiveRegion="polite"
            onPress={() => show('records')}
            style={styles.counter}
          >
            <Text
              maxFontSizeMultiplier={1.1}
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.white, styles.number, { fontSize: Math.min(size * 0.18, 48) }]}
            >
              {ml}
            </Text>
            <Text
              maxFontSizeMultiplier={1.1}
              style={[
                styles.white,
                {
                  fontWeight: '600',
                  fontSize: Math.max(15, Math.min(size * 0.081, 23)),
                  color: met ? '#9DFFE5' : 'white',
                },
              ]}
            >
              / {day.goalMl} ml
            </Text>
          </PressFeedback>
          <View
            pointerEvents="box-none"
            style={{ alignItems: 'center', width: '100%', maxWidth: 600 }}
          >
            <GlassDrop
              size={size}
              points={points}
              ml={ml}
              cup={cup}
              night={night}
              onMore={more}
              onDrink={() => quick()}
              animate={playing && !panel}
            />
            {undo && (
              <PressFeedback
                accessibilityRole="button"
                accessibilityLabel="撤销上一杯"
                onPress={() => dispatch({ type: 'undo' })}
                style={[styles.side, { left: side }]}
              >
                <Ionicons name="arrow-undo-outline" size={21} color="white" style={styles.white} />
                <Text
                  maxFontSizeMultiplier={1.15}
                  style={[styles.white, { fontSize: 15, fontWeight: '600' }]}
                >
                  撤销
                </Text>
              </PressFeedback>
            )}
            <PressFeedback
              accessibilityRole="button"
              accessibilityLabel="更多容量和今日记录"
              onPress={more}
              style={[styles.side, { right: side }]}
            >
              <Ionicons name="ellipsis-horizontal" size={29} color="white" style={styles.white} />
            </PressFeedback>
          </View>
        </View>
      </Animated.View>
      {full && <ClimateControls air={scene} set={set} close={close} />}
      {panel === 'custom' && <Editor amountOnly date={date} onDrink={saved} close={close} />}
      {(panel === 'more' || panel === 'partner' || panel === 'records') && (
        <FloatingPanel placement="bottom" style={{ backgroundColor: c.bg }} onDismiss={close}>
          {(dismiss, then) => (
            <>
              <View style={[ui.row, { paddingHorizontal: 21, paddingTop: 12, paddingBottom: 8 }]}>
                <Label size={19} bold>
                  {panel === 'partner' ? '我的山水' : panel === 'more' ? '选择杯量' : '今日饮水'}
                </Label>
                <PressFeedback
                  onPress={dismiss}
                  accessibilityRole="button"
                  accessibilityLabel="关闭"
                  style={styles.icon}
                >
                  <Ionicons name="close" size={23} color={c.sub} />
                </PressFeedback>
              </View>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  paddingHorizontal: 18,
                  paddingBottom: insets.bottom + 22,
                  gap: 15,
                }}
              >
                {panel === 'more' && (
                  <View style={ui.row}>
                    <ActionButton
                      style={ui.flex}
                      title={'半杯\n' + half + ' ml'}
                      onPress={() => quick(half, dismiss)}
                    />
                    <ActionButton
                      style={ui.flex}
                      disabled={large > 99999}
                      title={'大杯\n' + large + ' ml'}
                      onPress={() => quick(large, dismiss)}
                    />
                    <ActionButton
                      style={ui.flex}
                      title="自定义"
                      onPress={() => then(() => show('custom'))}
                    />
                  </View>
                )}
                {panel === 'more' && <Cups onDrink={(ml) => quick(ml, dismiss)} />}
                {panel === 'partner' ? (
                  <>
                    <View style={ui.row}>
                      <Portrait size={80} />
                      <View style={[ui.flex, { gap: 4 }]}>
                        <Label bold size={18}>
                          {world.name}
                        </Label>
                        <Label muted>
                          {age} · {night ? '靠在你身边打了个盹。' : '向你竖起了耳朵。'}
                        </Label>
                      </View>
                    </View>
                    <Label size={17} bold>
                      {label} · 生命力 {Number(vitality(state).toFixed(2))}
                    </Label>
                    {next && (
                      <Label muted>
                        累计 {next.at} 点生命力，解锁「{next.name}」。
                      </Label>
                    )}
                    <ActionButton
                      title="查看山野图鉴"
                      onPress={() => then(() => router.navigate('/guide'))}
                    />
                  </>
                ) : (
                  <Records key={date} date={date} />
                )}
              </ScrollView>
            </>
          )}
        </FloatingPanel>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden', backgroundColor: '#003849' },
  header: {
    position: 'absolute',
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  title: { gap: 3, flexShrink: 1, marginLeft: 8, marginRight: 'auto' },
  white: {
    color: 'white',
    textShadowColor: '#001B30',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  icon: { minWidth: 46, minHeight: 46, justifyContent: 'center', alignItems: 'center' },
  controls: { position: 'absolute', width: '100%', alignItems: 'center' },
  counter: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    maxWidth: '90%',
    gap: 7,
    minHeight: 44,
  },
  number: { flexShrink: 1, fontWeight: '800', fontVariant: ['tabular-nums'] },
  side: {
    position: 'absolute',
    top: '43%',
    minHeight: 48,
    minWidth: 66,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 4,
  },
});
