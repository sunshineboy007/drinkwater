import type { PropsWithChildren } from 'react';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { staggerProgress } from '../../constants/transitions';
import { useEntrance, useTransition } from './PageTransition';

export function useRows(count: number) {
  const { row, stagger } = useTransition();
  const total = row + Math.max(0, count - 1) * stagger;
  const clock = useEntrance(total, true);
  return { clock, total };
}

export function StaggerReveal({
  children,
  index,
  clock,
  total,
}: PropsWithChildren<{
  index: number;
  clock: SharedValue<number>;
  total: number;
}>) {
  const { row, stagger, lift } = useTransition();
  const reveal = useAnimatedStyle(() => {
    const fraction = staggerProgress(clock.value * total, index, row, stagger);
    return {
      opacity: fraction,
      transform: [{ translateY: lift * (1 - fraction) }],
    };
  });
  return <Animated.View style={[{ width: '50%' }, reveal]}>{children}</Animated.View>;
}
