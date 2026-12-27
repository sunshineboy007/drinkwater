import React from 'react';
import { MenuButton } from './SideMenu';
import { Banner } from './Lagoon';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDrinkingData } from '../hooks/DrinkingProvider';
import { validAmount } from '../utils/drinking';

const dawn = {
  bg: '#EFF6F4',
  surface: '#FFFFFF',
  ink: '#143E40',
  sub: '#526E6B',
  brand: '#006C6A',
  tint: '#DDF2EE',
  line: '#DCE6DD',
  danger: '#B03F32',
  on: '#FFFFFF',
  accent: '#F2B160',
};
const dusk = {
  bg: '#061B30',
  surface: '#102D44',
  ink: '#F1FBF9',
  sub: '#AAC1C7',
  brand: '#89E1D5',
  tint: '#173F53',
  line: '#305361',
  danger: '#FFAC9C',
  on: '#092D36',
  accent: '#FFCC8D',
};

export function usePalette() {
  return useDrinkingData().night ? dusk : dawn;
}

export function Page({
  title,
  sub,
  right,
  children,
  focus,
  menu = false,
}: React.PropsWithChildren<{
  menu?: boolean;
  title: string;
  sub?: string;
  right?: React.ReactNode;
  focus?: number;
}>) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingTop: insets.top + 14, paddingBottom: 38 }}>
        <Banner focus={focus} />
        <View
          style={[
            ui.row,
            {
              width: '100%',
              maxWidth: 620,
              paddingLeft: menu ? 10 : 21,
              paddingRight: 21,
              alignSelf: 'center',
            },
          ]}
        >
          {menu && <MenuButton />}
          <View style={{ flex: 1, gap: 4 }}>
            <Label size={27} bold color="white" style={ui.shadow}>
              {title}
            </Label>
            {sub && (
              <Label size={14} color="#F1FFFB" style={ui.shadow}>
                {sub}
              </Label>
            )}
          </View>
          {right}
        </View>
      </View>
      <ScrollView
        style={{
          marginTop: -22,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          backgroundColor: c.bg,
        }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: insets.bottom + 24,
          gap: 14,
          width: '100%',
          maxWidth: 620,
          alignSelf: 'center',
        }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {children}
      </ScrollView>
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
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          backgroundColor: kind === 'main' ? c.brand : kind === 'soft' ? c.tint : 'transparent',
          borderRadius: 15,
          paddingVertical: 11,
          paddingHorizontal: 12,
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 44,
          opacity: disabled ? 0.45 : pressed ? 0.65 : 1,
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
    </Pressable>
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
