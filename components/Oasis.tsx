import React from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useDrinkingData } from '../hooks/DrinkingProvider';

export function Fox({ size = 76 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Ellipse cx="51" cy="92" rx="43" ry="5" fill="#172F35" opacity=".17" />
      <Path fill="#CB592C" d="M31 90Q21 70 44 46L61 45Q81 77 65 89Z" />
      <Path fill="#FFF0CC" d="M40 55Q38 72 53 84Q64 64 59 54Z" />
      <Path fill="#F58A40" d="M28 91Q57 74 72 81Q89 88 90 57Q110 99 56 94Z" />
      <Path fill="#FFF0CC" d="M76 81Q88 80 90 57Q103 83 86 90Z" />
      <Path
        fill="#E97734"
        d="M15 44L12 4Q28 6 38 22Q49 19 59 22Q69 7 86 4L83 45Q77 58 49 67Q23 59 15 44"
      />
      <Path fill="#79412D" d="M18 14L22 34L32 25ZM80 14L67 25L77 34Z" />
      <Path fill="#FFF2D9" d="M13 42Q34 31 49 54Q65 32 85 42Q81 57 49 68Q19 58 13 42Z" />
      <Circle cx="34" cy="40" r="3.5" fill="#342C2E" />
      <Circle cx="64" cy="40" r="3.5" fill="#342C2E" />
      <Path fill="#342C2E" d="M43 53Q49 50 55 53Q49 63 43 53Z" />
    </Svg>
  );
}

export function Oasis({ stage, onFox }: { stage: number; onFox: () => void }) {
  const { night, world } = useDrinkingData();
  const p = night
    ? ['#142F55', '#507399', '#F8E8BB', '#34557A', '#23455F', '#487497', '#16435B', '#256160', '#12394A']
    : [
        '#87D4DB',
        '#FFF0C2',
        '#FFF9D2',
        '#8CB6AE',
        '#58918D',
        '#86DBD5',
        '#248C94',
        '#438465',
        '#175954',
      ];
  const sand = night ? '#456078' : '#EBC889';
  const bank = stage === 0 ? sand : night ? '#367166' : '#8DC178';
  return (
    <View style={{ borderRadius: 23, overflow: 'hidden', aspectRatio: 1.92, backgroundColor: p[0] }}>
      <Svg width="100%" height="100%" viewBox="0 0 360 188" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id="sky" x2="0%" y2="100%">
            <Stop stopColor={p[0]} />
            <Stop offset="1" stopColor={p[1]} />
          </LinearGradient>
          <LinearGradient id="lake" x2="0%" y2="100%">
            <Stop stopColor={p[5]} />
            <Stop offset="1" stopColor={p[6]} />
          </LinearGradient>
        </Defs>
        <Rect width="360" height="135" fill="url(#sky)" />
        <Circle cx="235" cy="48" r="37" opacity=".17" fill={p[2]} />
        <Circle cx="235" cy="48" r="23" fill={p[2]} />
        {night ? (
          <G>
            {[24, 48, 82, 96, 136, 173, 204, 278, 306, 333].map((x, i) => (
              <Circle
                key={x}
                cx={x}
                cy={10 + ((i * 17) % 49)}
                r={i % 3 === 0 ? 1.6 : 1}
                fill="#FFF6DC"
              />
            ))}
          </G>
        ) : (
          <Path
            fill="#FFFFE6"
            opacity=".76"
            d="M18 41Q40 36 50 36Q70 12 90 34Q106 32 121 41ZM267 54Q289 52 299 44Q313 32 330 49L355 54Z"
          />
        )}
        <Path
          fill={p[3]}
          d="M0 71L34 53 61 69 93 44 108 46 156 81 199 66 228 89 272 60 292 73 328 38 360 57V146H0Z"
        />
        <Path
          fill={p[4]}
          d="M0 72Q44 55 104 94L150 100L169 117H0ZM360 59L320 78L285 80L243 102L178 117H360Z"
        />
        {stage >= 2 && <Path fill={p[5]} d="M290 79L300 79L296 99Q290 116 256 117Q289 106 290 96Z" />}
        <Path fill={bank} d="M0 91Q61 90 92 104Q126 111 201 109Q310 108 360 86V188H0Z" />
        <Path
          fill="url(#lake)"
          d="M71 115Q166 105 315 111Q254 121 274 128Q298 137 362 141V188H0V150Q86 153 134 131Q145 123 71 115Z"
        />
        <Path
          stroke={p[2]}
          opacity=".72"
          strokeWidth="2"
          strokeLinecap="round"
          d="M207 116h36m-51 6h30m8 4h20m-61 11h48m-78 12h43m-66 15h32m76-5h48"
        />
        <Path
          fill={bank}
          d="M0 125Q31 114 67 132Q102 137 141 148L62 188H0ZM360 133Q287 139 292 157L217 188H360Z"
        />
        {[
          [24, 138, 1],
          [341, 147, 1.1],
          [56, 121, 0.55],
          [308, 112, 0.5],
          [12, 150, 1.45],
          [326, 128, 0.95],
          [72, 116, 0.4],
          [288, 115, 0.4],
        ]
          .slice(0, [0, 2, 4, 8][stage])
          .map(([x, y, k], i) => (
            <G key={x} transform={`translate(${x} ${y}) scale(${stage === 1 ? k * 0.4 : k})`}>
              <Path d="M-2 0L0 -64 3 0Z" fill={p[8]} />
              <Path
                d="M0 -89Q-10 -67 -21 -54L-14 -55L-30 -29Q0 -16 30 -29L14 -55L22 -53Z"
                fill={i % 2 ? p[8] : p[7]}
              />
              <Path d="M0 -89L-21 -54L-14 -55L-30 -29L-4 -34Z" fill={p[5]} opacity=".2" />
            </G>
          ))}
        <Path
          fill={p[8]}
          d="M0 161Q40 150 69 179L118 188H0ZM241 188Q278 169 316 169Q315 160 311 154Q331 160 330 167Q342 142 360 139V188Z"
        />
        <Path
          fill={p[7]}
          d="M26 164V146Q11 146 12 131Q15 124 19 131Q19 139 26 138V114Q32 105 37 114V133Q45 133 44 125Q50 119 53 125Q55 140 37 141V164Z"
        />
        {stage > 0 &&
          [18, 49, 302, 335, 352].map((x) => (
            <Circle key={x} cx={x} cy={171 + (x % 15)} r="3.4" fill="#FFDB84" />
          ))}
      </Svg>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'轻触伙伴' + world?.name}
        onPress={onFox}
        style={({ pressed }) => ({
          position: 'absolute',
          left: '16%',
          bottom: '18%',
          opacity: pressed ? 0.75 : 1,
        })}
      >
        <Fox size={66} />
      </Pressable>
    </View>
  );
}
