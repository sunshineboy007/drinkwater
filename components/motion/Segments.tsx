import { useEffect } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  interpolateColor,
  type SharedValue,
} from 'react-native-reanimated';
import { usePalette } from '../Journal';
import { glide, useTransition } from './PageTransition';

function Caption({
  text,
  position,
  index,
  selected,
}: {
  text: string;
  position: SharedValue<number>;
  index: number;
  selected: boolean;
}) {
  const { on, brand } = usePalette();
  const { lift } = useTransition();
  const color = useAnimatedStyle(() => ({
    color: lift
      ? interpolateColor(
          Math.min(1, Math.abs(position.value - index)),
          [0, 0.34, 0.66, 1],
          [on, on, brand, brand],
        )
      : selected
        ? on
        : brand,
  }));
  return <Animated.Text style={[styles.text, color]}>{text}</Animated.Text>;
}

export function Segments({
  labels,
  selected,
  onChange,
  style,
}: {
  labels: readonly string[];
  selected: number;
  onChange: (index: number) => void;
  style?: ViewStyle;
}) {
  const c = usePalette();
  const { swap, lift } = useTransition();
  const position = useSharedValue(selected);
  const size = useSharedValue(0);
  useEffect(() => {
    position.value = lift ? withTiming(selected, { duration: swap, easing: glide }) : selected;
  }, [selected, position, swap, lift]);
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: size.value * (lift ? position.value : selected) }],
    opacity: size.value ? 1 : 0,
  }));
  return (
    <View
      style={[styles.track, { backgroundColor: c.tint }, style]}
      onLayout={(e) => {
        size.value = e.nativeEvent.layout.width / labels.length;
      }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.slider,
          {
            backgroundColor: c.brand,
            width: `${100 / labels.length}%`,
          },
          slide,
        ]}
      />
      {labels.map((text, i) => (
        <Pressable
          key={text}
          accessibilityRole="button"
          accessibilityState={{ selected: selected === i }}
          accessibilityLabel={text}
          style={styles.option}
          onPress={() => onChange(i)}
        >
          <Caption text={text} index={i} position={position} selected={selected === i} />
        </Pressable>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: 24, overflow: 'hidden' },
  slider: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 24 },
  option: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 4,
    paddingVertical: 10,
  },
  text: { textAlign: 'center', fontSize: 14, fontWeight: '700', lineHeight: 20 },
});
