import React from 'react';
import { Image, View, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { useDrinkingData } from '../hooks/DrinkingProvider';

import ClimatePlate from './ClimatePlate';
import type { Atmosphere } from '../utils/environment';
import { dayPerches } from '../utils/dayFlight';

const sunlight = require('../assets/oasis-day.png');
const moonlight = require('../assets/oasis-night.png');
const ratio = 899 / 1750;

export function useArtwork() {
  return useDrinkingData().night ? moonlight : sunlight;
}

// Keep the same registration for the artwork, fox hit target and stage details.
export function artFrame(width: number, height: number) {
  // Cap horizontal cropping on tall phones. Extend the deep pool below the art.
  const w = Math.min(width * 1.045, Math.max(width, height * ratio));
  const h = w / ratio;
  return { width: w, height: h, left: (width - w) * 0.52, top: Math.min(0, (height - h) * 0.39) };
}

export function Pond({
  width,
  height,
  stage,
  animateDay = false,
  scene,
}: {
  width: number;
  height: number;
  stage: number;
  animateDay?: boolean;
  scene?: Atmosphere;
}) {
  const data = useDrinkingData();
  const night = scene ? scene.phase === 'night' : data.night;
  const source = night ? moonlight : sunlight;
  const frame = artFrame(width, height);
  const deep = night ? '#001C34' : '#003747';
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: deep }]}
    >
      <View style={{ position: 'absolute', ...frame }}>
        {/* Override the bundled asset's intrinsic dp size on Android. */}
        <Image
          style={{ width: frame.width, height: frame.height }}
          source={source}
          fadeDuration={0}
          resizeMode="contain"
        />
        {scene && <ClimatePlate scene={scene} width={frame.width} />}
        {height > frame.height && (
          <View style={{ position: 'absolute', bottom: -1, width: '100%', height: '14%' }}>
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id="poolEdge" x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset={0} stopColor={deep} stopOpacity="0" />
                  <Stop offset={0.98} stopColor={deep} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#poolEdge)" />
            </Svg>
          </View>
        )}
        {stage > 0 && (scene?.cloud ?? 0) < 0.73 && (night || !animateDay) && (
          <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 899 1750">
            <Defs>
              <RadialGradient id="lantern" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset={0} stopColor="#FFFFE7" />
                <Stop offset={0.16} stopColor="#FDFCA4" />
                <Stop offset={1} stopColor="#D4FF45" stopOpacity="0" />
              </RadialGradient>
            </Defs>
            {dayPerches.slice(0, stage * 3).map(([x, y], i) =>
              night ? (
                <Circle key={x} cx={x} cy={y} r={i % 2 ? 17 : 25} fill="url(#lantern)" />
              ) : (
                <G
                  key={x}
                  transform={`translate(${x} ${y}) rotate(${i % 2 ? -24 : 32}) scale(${i % 3 === 0 ? 0.78 : 0.52})`}
                >
                  <Path
                    d="M0 2C-28-36 -35-16 -17 0Q-20 18-1 7Q18 21 15 0C32-36 5-18 0 2Z"
                    fill={i % 2 ? '#FFDD7C' : '#5BE2FF'}
                    stroke="#30445B"
                    strokeWidth={2}
                  />
                  <Path d="M-11 -8L0 4 9-9M0-3V9" stroke="#334361" fill="none" strokeWidth={2} />
                </G>
              ),
            )}
          </Svg>
        )}
      </View>
    </View>
  );
}

export function Shade({ night }: { night: boolean }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="edge" x1="0" y1="0" x2="0" y2="100%">
            <Stop offset={0} stopColor="#001526" stopOpacity={night ? 0.33 : 0.53} />
            <Stop offset={0.18} stopColor="#001526" stopOpacity="0" />
            <Stop offset={0.48} stopColor="#001628" stopOpacity="0" />
            <Stop offset={0.61} stopColor="#00182A" stopOpacity={night ? 0.17 : 0.36} />
            <Stop offset={0.78} stopColor="#001928" stopOpacity={0.08} />
            <Stop offset={1} stopColor="#001427" stopOpacity={0.52} />
          </LinearGradient>
          <RadialGradient id="title" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset={0} stopColor="#001E2A" stopOpacity={0.68} />
            <Stop offset={1} stopColor="#001E2A" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#edge)" />
        <Ellipse cx="25%" cy="9%" rx="43%" ry="9%" fill="url(#title)" />
      </Svg>
    </View>
  );
}

export function Portrait({ size = 64 }: { size?: number }) {
  const source = useArtwork();
  const { night } = useDrinkingData();
  const w = size * (night ? 2.18 : 2.32);
  const h = w / ratio;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        backgroundColor: '#125678',
      }}
    >
      <Image
        source={source}
        fadeDuration={0}
        style={{
          position: 'absolute',
          width: w,
          height: h,
          left: size / 2 - w * (night ? 0.775 : 0.735),
          top: size / 2 - h * (night ? 0.4 : 0.376),
        }}
      />
    </View>
  );
}

// Each secondary page uses a different view into the same illustration.
export function Banner({ focus = 0.3 }: { focus?: number }) {
  const source = useArtwork();
  const { width } = useWindowDimensions();
  const h = width / ratio;
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: '#0A4054' }]}
    >
      <Image
        source={source}
        fadeDuration={0}
        style={{ position: 'absolute', width, height: h, top: 90 - h * focus }}
      />
      <View style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="veil" x1="0%" y1="0%" x2="100%" y2="35%">
              <Stop offset={0} stopColor="#032037" stopOpacity={0.82} />
              <Stop offset={0.6} stopColor="#002435" stopOpacity={0.62} />
              <Stop offset={1} stopColor="#032637" stopOpacity={0.16} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#veil)" />
        </Svg>
      </View>
    </View>
  );
}
