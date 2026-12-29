import { useEffect, type PropsWithChildren } from 'react';
import {
  Easing as NativeEasing,
  type Animated as NativeAnimated,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  chartEntrance,
  chartExitShare,
  navigationMotion,
  type Transition,
} from '../../constants/transitions';
import { useMotion } from '../../hooks/Motion';

export function useTransition() {
  // A native modal can take window focus while its controls still need to animate.
  const { mode, foreground } = useMotion();
  return navigationMotion(mode, foreground);
}

// Expo Router supplies an Animated.Value in [-1, 1] with 0 at the active tab.
// Let the native tab navigator retain/detach screens; don't take snapshots of the lake.
export function tabTransition({ tab, lift }: Transition, backgroundColor: string) {
  const sceneStyle = { backgroundColor };
  if (!tab) return { animation: 'none' as const, sceneStyle };
  return {
    animation: 'fade' as const,
    sceneStyle,
    transitionSpec: {
      animation: 'timing' as const,
      config: { duration: tab, easing: NativeEasing.bezier(0.26, 0.08, 0.22, 1) },
    },
    sceneStyleInterpolator({ current }: { current: { progress: NativeAnimated.Value } }) {
      const inputRange = [-1, 0, 1];
      const opacity = current.progress.interpolate({ inputRange, outputRange: [0, 1, 0] });
      const translateY = current.progress.interpolate({
        inputRange,
        outputRange: [lift, 0, lift],
      });
      return { sceneStyle: { opacity, transform: [{ translateY }] } };
    },
  };
}

export const easeOut = Easing.bezier(0.2, 0.72, 0.22, 1);
export const glide = Easing.bezier(0.32, 0.06, 0.16, 1);

// Reveal once, including when first rendered with animations disabled. Never replay
// an entrance just because the phone resumed or the user changed motion settings.
export function useEntrance(duration: number, linear = false) {
  const progress = useSharedValue(duration ? 0 : 1);
  useEffect(() => {
    progress.value = duration
      ? withTiming(1, { duration, easing: linear ? Easing.linear : easeOut })
      : 1;
  }, [progress, duration, linear]);
  return progress;
}

export function FadeThrough({
  children,
  direction = 0,
  style,
  chart = false,
  passThrough = false,
}: PropsWithChildren<{
  direction?: number;
  chart?: boolean;
  passThrough?: boolean;
  style?: ViewStyle;
}>) {
  const { swap, lift } = useTransition();
  const progress = useEntrance(swap, chart);
  const appear = useAnimatedStyle(() => {
    const visible = chart ? chartEntrance(progress.value) : progress.value;
    return {
      opacity: visible,
      transform: [{ translateX: direction * lift * 1.5 * (1 - visible) }],
    };
  });
  return (
    <Animated.View
      pointerEvents={passThrough ? 'box-none' : 'auto'}
      exiting={chart && swap ? FadeOut.duration(swap * chartExitShare) : undefined}
      style={[style, appear]}
    >
      {children}
    </Animated.View>
  );
}
