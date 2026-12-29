import { useEffect } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { easeOut, useTransition } from './PageTransition';

const Button = Animated.createAnimatedComponent(Pressable);

export function PressFeedback({
  style,
  onPressIn,
  onPressOut,
  disabled,
  ...props
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  const { press } = useTransition();
  const down = useSharedValue(0);
  useEffect(() => {
    if (disabled || !press) down.value = 0;
  }, [disabled, press, down]);
  const feedback = useAnimatedStyle(() => ({
    transform: [{ scale: press ? 1 - down.value * 0.015 : 1 }],
    opacity: 1 - down.value * 0.19,
  }));
  return (
    <Button
      {...props}
      disabled={disabled}
      style={[style, !disabled && feedback]}
      onPressIn={(e) => {
        down.value = press ? withTiming(1, { duration: press, easing: easeOut }) : 0.8;
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        down.value = press ? withTiming(0, { duration: press + 25, easing: easeOut }) : 0;
        onPressOut?.(e);
      }}
    />
  );
}
