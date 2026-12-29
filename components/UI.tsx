import React from 'react';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { PressFeedback } from './motion/PressFeedback';
import { useTransition } from './motion/PageTransition';
import InkReveal from './motion/InkReveal';
import { MenuButton } from './SideMenu';
import { Brush, Panorama, usePalette, type Art } from './Journal';
import { Ionicons } from '@expo/vector-icons';
export { usePalette } from './Journal';
import {
  useWindowDimensions,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { validAmount } from '../utils/drinking';

export function Page({
  title,
  sub,
  right,
  children,
  menu = false,
  art = 'valley',
  hero,
  back,
  reveal = false,
  sheet = false,
}: React.PropsWithChildren<{
  menu?: boolean;
  title: string;
  sub?: string;
  right?: React.ReactNode;
  art?: Art;
  hero?: React.ReactNode;
  back?: () => void;
  reveal?: boolean;
  sheet?: boolean;
}>) {
  const c = usePalette(),
    ins = useSafeAreaInsets(),
    { width } = useWindowDimensions();
  const w = Math.min(width, 560);
  const high = art !== 'valley';
  const { parallax } = useTransition();
  const offset = useSharedValue(0);
  const scroll = useAnimatedScrollHandler((e) => {
    offset.value = Math.max(0, e.contentOffset.y);
  });
  const h = high ? Math.round(w * (art === 'fox' ? 0.72 : 0.59)) : Math.round(w * 0.31);
  return (
    <View
      style={[
        sheet ? { flexShrink: 1 } : { flex: 1, paddingTop: ins.top },
        { backgroundColor: c.bg },
      ]}
    >
      <Animated.ScrollView
        style={sheet ? { flexGrow: 0, flexShrink: 1 } : undefined}
        onScroll={parallax ? scroll : undefined}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{
          width: '100%',
          maxWidth: 560,
          alignSelf: 'center',
          paddingBottom: ins.bottom + 26,
        }}
      >
        <View style={{ minHeight: h, paddingBottom: high ? 20 : 12 }}>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
            <Panorama art={art} offset={offset} height={h} parallax={parallax} />
            {reveal && <InkReveal width={w} color={c.bg} />}
          </View>
          <View
            style={[
              ui.row,
              {
                justifyContent: 'flex-start',
                paddingLeft: menu || back ? 6 : 18,
                paddingRight: 16,
                paddingTop: 5,
                gap: 7,
              },
            ]}
          >
            {menu && <MenuButton color={c.ink} />}
            {back && (
              <PressFeedback
                accessibilityRole="button"
                accessibilityLabel="返回我的"
                onPress={back}
                style={{
                  width: 44,
                  height: 46,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="arrow-back" size={26} color={c.ink} />
              </PressFeedback>
            )}
            <View style={ui.flex}>
              <Brush seal size={Math.min(37, w * (title.length > 5 ? 0.075 : 0.089))}>
                {title}
              </Brush>
            </View>
            {right}
          </View>
          {sub && (
            <View
              style={{
                alignSelf: 'flex-start',
                marginHorizontal: 16,
                borderRadius: 12,
                paddingVertical: 4,
                paddingHorizontal: 9,
                backgroundColor: c.bg + 'D9',
              }}
            >
              <Label size={13}>{sub}</Label>
            </View>
          )}
          {hero}
        </View>
        <View style={{ paddingHorizontal: 16, gap: 14 }}>{children}</View>
      </Animated.ScrollView>
    </View>
  );
}

export function Label({
  children,
  muted,
  bold,
  color,
  size = 14,
  style,
}: React.PropsWithChildren<{
  muted?: boolean;
  bold?: boolean;
  color?: string;
  size?: number;
  style?: TextStyle;
}>) {
  const c = usePalette();
  return (
    <Text
      style={[
        {
          color: color ?? (muted ? c.sub : c.ink),
          fontSize: size,
          fontWeight: bold ? '700' : '400',
          lineHeight: Math.round(size * 1.45),
          fontVariant: ['tabular-nums'],
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Card({
  title,
  children,
  style,
}: React.PropsWithChildren<{ title?: string; style?: ViewStyle }>) {
  const c = usePalette();
  return (
    <View
      style={[
        {
          backgroundColor: c.surface,
          borderRadius: 20,
          padding: 17,
          gap: 14,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.line,
        },
        style,
      ]}
    >
      {title && (
        <Label size={17} bold>
          {title}
        </Label>
      )}
      {children}
    </View>
  );
}

export function ActionButton({
  title,
  onPress,
  disabled,
  kind = 'soft',
  style,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  kind?: 'main' | 'soft' | 'link' | 'danger';
  style?: ViewStyle;
}) {
  const c = usePalette();
  return (
    <PressFeedback
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          backgroundColor: kind === 'main' ? c.brand : kind === 'soft' ? c.tint : 'transparent',
          borderRadius: 22,
          paddingVertical: 11,
          paddingHorizontal: 12,
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 44,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      <Label
        bold
        color={kind === 'main' ? c.on : kind === 'danger' ? c.danger : c.brand}
        style={{ textAlign: 'center' }}
      >
        {title}
      </Label>
    </PressFeedback>
  );
}

export function Field({
  label,
  value,
  change,
  numeric = false,
  placeholder,
  maxLength,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  numeric?: boolean;
  placeholder?: string;
  maxLength?: number;
}) {
  const c = usePalette();
  return (
    <View style={{ gap: 7 }}>
      <Label muted>{label}</Label>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={change}
        keyboardType={numeric ? 'number-pad' : 'default'}
        maxLength={maxLength ?? (numeric ? 5 : 16)}
        placeholder={placeholder}
        placeholderTextColor={c.sub}
        style={{
          borderRadius: 14,
          paddingHorizontal: 14,
          paddingVertical: 11,
          color: c.ink,
          backgroundColor: c.bg,
          fontSize: 17,
          borderWidth: 1,
          borderColor: c.line,
        }}
      />
    </View>
  );
}

export const isMl = (v: string) => /^\d+$/.test(v) && validAmount(Number(v));
export const ui = StyleSheet.create({
  shadow: {
    textShadowColor: '#001723CC',
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 1 },
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  center: { textAlign: 'center' },
  flex: { flex: 1 },
});
