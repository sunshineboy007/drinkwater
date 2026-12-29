import { useEffect, useRef, type PropsWithChildren } from 'react';
import { Text, TextInput, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { usePalette } from '../Journal';
import { easeOut, useTransition } from './PageTransition';

const NumberText = Animated.createAnimatedComponent(TextInput);

export function Average({ amount }: { amount: number }) {
  const c = usePalette();
  const { chart, swap } = useTransition();
  const first = useRef(true);
  const number = useSharedValue(chart ? 0 : amount);
  useEffect(() => {
    number.value = chart
      ? withTiming(amount, { duration: first.current ? chart : swap, easing: easeOut })
      : amount;
    first.current = false;
  }, [amount, number, swap, chart]);
  const digits = useAnimatedProps(() => {
    const text = String(Math.round(number.value));
    return { text, defaultValue: text };
  });
  return (
    <View
      accessible
      accessibilityLabel={amount + ' 毫升'}
      style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center' }}
    >
      <NumberText
        pointerEvents="none"
        accessible={false}
        importantForAccessibility="no"
        editable={false}
        focusable={false}
        caretHidden
        underlineColorAndroid="transparent"
        animatedProps={digits}
        style={{
          color: c.ink,
          padding: 0,
          fontSize: 44,
          fontFamily: 'serif',
          fontWeight: 'bold',
          fontVariant: ['tabular-nums'],
          textAlign: 'center',
        }}
      />
      <Text style={{ fontFamily: 'serif', fontSize: 20, fontWeight: 'bold', color: c.ink }}>
        {' '}
        ml
      </Text>
    </View>
  );
}

// One progress value for the whole week. Scaling is anchored at the baseline.
export function GrowingBar({
  progress,
  height,
  children,
}: PropsWithChildren<{
  progress: SharedValue<number>;
  height: number;
}>) {
  const grow = useAnimatedStyle(() => ({
    transform: [{ scaleY: Math.max(0.001, progress.value) }],
  }));
  return (
    <Animated.View
      style={[
        {
          height,
          width: '74%',
          borderTopLeftRadius: 8,
          borderTopRightRadius: 8,
          overflow: 'hidden',
          transformOrigin: 'center bottom',
        },
        grow,
      ]}
    >
      {children}
    </Animated.View>
  );
}
