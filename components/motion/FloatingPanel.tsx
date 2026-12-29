import { useRef, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useTransition } from './PageTransition';
import { usePresentation } from './usePresentation';

type PanelProps = {
  onDismiss: () => void;
  placement?: 'center' | 'bottom' | 'full';
  dismissOnBackdrop?: boolean;
  style?: ViewStyle;
  children: (close: () => void, then: (next: () => void) => void) => ReactNode;
};

export function FloatingPanel({
  placement = 'center',
  onDismiss,
  style,
  children,
  dismissOnBackdrop = true,
}: PanelProps) {
  const { panel, dismiss: exit, rise, shrink } = useTransition();
  const next = useRef<(() => void) | undefined>(undefined);
  const { progress, closing, dismiss } = usePresentation(
    true,
    () => {
      onDismiss();
      next.current?.();
    },
    panel,
    exit,
  );
  const full = placement === 'full';
  const bottom = placement === 'bottom';
  const curtain = useAnimatedStyle(() => ({ opacity: 0.28 * progress.value }));
  const surface = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateY: (1 - progress.value) * rise },
      { scale: 1 - (1 - progress.value) * shrink },
    ],
  }));
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={dismiss}
    >
      <View style={[styles.frame, bottom && styles.bottom, !bottom && !full && styles.center]}>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.shade, curtain]}
        />
        {!full && dismissOnBackdrop && (
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={dismiss}
            accessibilityRole="button"
            accessibilityLabel="收起"
          />
        )}
        <Animated.View
          accessibilityViewIsModal
          pointerEvents={closing ? 'none' : 'auto'}
          style={[full && styles.full, bottom && styles.sheet, style, surface]}
        >
          {children(dismiss, (after) => {
            if (!closing && !next.current) {
              next.current = after;
              dismiss();
            }
          })}
        </Animated.View>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  frame: { flex: 1, justifyContent: 'center' },
  shade: { backgroundColor: '#00130F' },
  center: { padding: 22 },
  bottom: { justifyContent: 'flex-end' },
  full: { flex: 1 },
  sheet: {
    width: '100%',
    maxWidth: 620,
    maxHeight: '80%',
    alignSelf: 'center',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
});
