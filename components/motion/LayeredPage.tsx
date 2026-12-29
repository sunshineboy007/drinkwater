import { useCallback, useEffect, useMemo, type PropsWithChildren, type ReactNode } from 'react';
import { BackHandler, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { backProgress, finishBack } from '../../constants/transitions';
import { useDrawerLock } from '../SideMenu';
import { usePalette } from '../Journal';
import { easeOut, useTransition } from './PageTransition';
import { usePresentation } from './usePresentation';

type Props = PropsWithChildren<{
  page?: (back: () => void) => ReactNode;
  direct?: boolean;
  onDismiss: () => void;
}>;

export function LayeredPage({ children, page, direct, onDismiss }: Props) {
  const { width } = useWindowDimensions();
  const { bg, night } = usePalette();
  const { push, pop, depth, dim } = useTransition();
  const shown = !!page;
  useDrawerLock(shown);
  const {
    progress,
    dismiss: close,
    closing,
  } = usePresentation(shown, onDismiss, push, pop, direct);
  const dragging = useSharedValue(false);
  const dismiss = useCallback(() => {
    // Back can be pressed while a finger is still tracking the page. Do not let
    // the gesture cancellation spring the sheet back over a committed return.
    dragging.value = false;
    close();
  }, [close, dragging]);
  useEffect(() => {
    if (!shown || Platform.OS !== 'android') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => listener.remove();
  }, [shown, dismiss]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(shown && !closing)
        .maxPointers(1)
        .hitSlop({ left: 0, width: Math.min(82, width * 0.24) })
        .activeOffsetX(12)
        .failOffsetX(-8)
        .failOffsetY([-10, 10])
        .onStart(() => {
          dragging.value = progress.value >= 0.99;
        })
        .onUpdate((e) => {
          if (dragging.value && depth) progress.value = 1 - backProgress(e.translationX, width);
        })
        .onFinalize((e, success) => {
          if (!dragging.value) return;
          dragging.value = false;
          if (success && finishBack(backProgress(e.translationX, width), e.velocityX)) {
            scheduleOnRN(dismiss);
          } else if (depth) {
            progress.value = withTiming(1, { duration: 175, easing: easeOut });
          }
        }),
    [shown, closing, width, dragging, progress, depth, dismiss],
  );

  const below = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - depth * progress.value }],
  }));
  const shade = useAnimatedStyle(() => ({ opacity: dim * progress.value }));
  const sheet = useAnimatedStyle(() => ({
    opacity: depth ? 1 : progress.value,
    transform: [{ translateX: depth ? width * (1 - progress.value) : 0 }],
  }));
  return (
    <View style={{ flex: 1, overflow: 'hidden', backgroundColor: bg }}>
      <Animated.View
        style={[styles.base, shown && below]}
        pointerEvents={shown ? 'none' : 'auto'}
        accessibilityElementsHidden={shown}
        importantForAccessibility={shown ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </Animated.View>
      {shown && (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, shade]} />
      )}
      {page && (
        <GestureDetector gesture={pan}>
          <Animated.View
            collapsable={false}
            accessibilityViewIsModal
            pointerEvents={closing ? 'none' : 'auto'}
            style={[StyleSheet.absoluteFill, { backgroundColor: bg }, sheet]}
          >
            {!!depth && (
              <View
                pointerEvents="none"
                style={[styles.edge, { boxShadow: `-4px 0 14px ${night ? '#0006' : '#392D1E26'}` }]}
              />
            )}
            {page(dismiss)}
          </Animated.View>
        </GestureDetector>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  base: { flex: 1 },
  dim: { backgroundColor: '#100D09' },
  edge: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 8 },
});
