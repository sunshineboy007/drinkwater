import React, { createContext, useContext } from 'react';
import { Image, View, Text, StyleSheet, type ImageSourcePropType } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop, Path } from 'react-native-svg';
import { useFonts } from 'expo-font';
import { useDrinkingData } from '../hooks/DrinkingProvider';

const paper = {
  night: false,
  bg: '#FCF7EE',
  surface: '#FFFCF6',
  ink: '#122E1B',
  sub: '#506551',
  brand: '#225F39',
  tint: '#E3ECDC',
  line: '#C8CBB8',
  danger: '#A43720',
  on: '#FFFFFF',
  accent: '#B55E0D',
  gold: '#F7B443',
};
const pine = {
  night: true,
  bg: '#071E1A',
  surface: '#102B24',
  ink: '#FFF2D4',
  sub: '#C9CFB3',
  brand: '#C9DF87',
  tint: '#243F32',
  line: '#476252',
  danger: '#FFB89C',
  on: '#112616',
  accent: '#FCD37A',
  gold: '#FFBE4D',
};
export function usePalette() {
  return useDrinkingData().night ? pine : paper;
}

const BrushFont = createContext(false);
export function JournalFonts({ children }: React.PropsWithChildren) {
  const [ready] = useFonts({
    YinshanBrush: require('@expo-google-fonts/ma-shan-zheng/400Regular/MaShanZheng_400Regular.ttf'),
  });
  return <BrushFont.Provider value={ready}>{children}</BrushFont.Provider>;
}
export function Brush({
  children,
  size = 31,
  seal = false,
}: {
  children: React.ReactNode;
  size?: number;
  seal?: boolean;
}) {
  const ready = useContext(BrushFont),
    c = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1 }}>
      <Text
        maxFontSizeMultiplier={1.22}
        style={{
          flexShrink: 1,
          color: c.ink,
          fontFamily: ready ? 'YinshanBrush' : undefined,
          fontWeight: ready ? 'normal' : '700',
          fontSize: size,
          lineHeight: Math.ceil(size * 1.3),
        }}
      >
        {children}
      </Text>
      {seal && (
        <View
          accessible={false}
          style={{ borderColor: '#C74525', borderWidth: 1.1, padding: 1, borderRadius: 3 }}
        >
          <Text
            allowFontScaling={false}
            style={{
              backgroundColor: '#C74525',
              color: '#FFF1D6',
              fontSize: 10,
              lineHeight: 13,
            }}
          >
            山
          </Text>
        </View>
      )}
    </View>
  );
}

// Bounded viewports keep one shared atlas per illustration set. All labels are native text.
function Crop({
  source,
  x,
  y,
  w,
  h,
  tint,
}: {
  source: ImageSourcePropType;
  x: number;
  y: number;
  w: number;
  h: number;
  tint?: string;
}) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <Image
        accessible={false}
        fadeDuration={0}
        source={source}
        resizeMode="stretch"
        style={{
          position: 'absolute',
          width: `${100 / w}%`,
          height: `${100 / h}%`,
          left: `${(-100 * x) / w}%`,
          top: `${(-100 * y) / h}%`,
          tintColor: tint,
        }}
      />
    </View>
  );
}
export function Item({ index, size = 42 }: { index: number; size?: number }) {
  const col = index % 3,
    row = Math.floor(index / 3),
    ys = [0, 0.34, 0.633, 0.95];
  return (
    <View style={{ width: size, height: size }}>
      <Crop
        source={require('../assets/journal/items.png')}
        x={col / 3}
        y={ys[row]}
        w={1 / 3}
        h={ys[row + 1] - ys[row]}
      />
    </View>
  );
}
export function Specimen({
  index,
  size,
  locked = false,
}: {
  index: number;
  size: number;
  locked?: boolean;
}) {
  const c = usePalette(),
    row = Math.floor(index / 4),
    ys = [0, 0.335, 0.635, 1];
  return (
    <View style={{ width: size, height: size, opacity: locked ? 0.21 : 1 }}>
      <Crop
        source={require('../assets/journal/species.png')}
        x={(index % 4) / 4}
        y={ys[row]}
        w={0.25}
        h={ys[row + 1] - ys[row]}
        tint={locked ? c.sub : undefined}
      />
    </View>
  );
}
export type Art = 'fox' | 'bell' | 'valley';
export function Panorama({
  art = 'valley',
  offset,
  height,
  parallax,
}: {
  art?: Art;
  offset: SharedValue<number>;
  height: number;
  parallax: number;
}) {
  const drift = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.min(height, offset.value) * parallax }],
  }));
  const c = usePalette(),
    row = art === 'fox' ? 0 : art === 'bell' ? 1 : 2;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, drift]}>
        <Crop
          source={require('../assets/journal/scenes.png')}
          x={(c.night ? 0.5 : 0) + 0.002}
          y={row / 3 + 0.002}
          w={0.496}
          h={art === 'valley' ? 0.245 : 0.329}
        />
      </Animated.View>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="veil" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset={0} stopColor={c.bg} stopOpacity={0.14} />
            <Stop offset={art === 'valley' ? 0.62 : 0.82} stopColor={c.bg} stopOpacity={0} />
            <Stop offset={1} stopColor={c.bg} />
          </LinearGradient>
          <LinearGradient id="mist" x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset={0} stopColor={c.bg} stopOpacity={0.72} />
            <Stop offset={0.63} stopColor={c.bg} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#mist)" />
        <Rect width="100%" height="100%" fill="url(#veil)" />
      </Svg>
    </View>
  );
}

export function Mountains({
  bar = false,
  met = false,
  index = 0,
}: {
  bar?: boolean;
  met?: boolean;
  index?: number;
}) {
  const c = usePalette();
  const id = 'mountain' + React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const base = c.night ? '#58865C' : '#4B9564',
    faint = c.night ? '#163B31' : '#E3EED8';
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset={0} stopColor={met ? c.gold : base} stopOpacity={bar ? 1 : 0.07} />
            <Stop offset={0.32} stopColor={base} stopOpacity={bar ? 0.87 : 0.05} />
            <Stop offset={1} stopColor={faint} />
          </LinearGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${id})`} />
        {[0, 1, 2].map((k) => {
          const line = Array.from({ length: 51 }, (_, n) => {
            const x = n * 2,
              a = x + index * 101 + k * 21;
            const y =
              (bar ? 51 : 48) +
              k * 17 +
              Math.sin(a * 0.065) * 9 +
              Math.cos(a * 0.25) * 2.7 +
              Math.sin(a * 8.37) * 1.9 +
              (bar ? 0 : 18 * Math.sin(x * 0.031));
            return (n ? 'L' : 'M') + x + ' ' + y;
          }).join(' ');
          return (
            <Path
              key={k}
              d={line + ' L100 100H0Z'}
              fill={k === 1 ? faint : base}
              opacity={bar ? 0.45 : 0.15}
            />
          );
        })}
      </Svg>
    </View>
  );
}
