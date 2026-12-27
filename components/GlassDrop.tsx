import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

const outline =
  'M130 10 C116 44 68 71 68 112 C68 148 96 166 130 166 C164 166 192 148 192 112 C192 71 144 44 130 10Z';

// Animate only this control, including the ring when a full cup is logged after the goal.
function useFill(value: number, ml: number, animate: boolean) {
  const [frame, setFrame] = useState({ level: value, pulse: 1 });
  const current = useRef(value);
  const previous = useRef({ value, ml });
  useEffect(() => {
    const changed = previous.current.value !== value || previous.current.ml !== ml;
    previous.current = { value, ml };
    if (!animate || !changed) {
      current.current = value;
      setFrame({ level: value, pulse: 1 });
      return;
    }
    const initial = current.current;
    let id: number, start: number | undefined;
    function tick(t: number) {
      start ??= t;
      const pulse = Math.min(1, (t - start) / 740);
      const ease = 1 - Math.pow(1 - Math.min(1, pulse * 1.5), 3);
      current.current = initial + (value - initial) * ease;
      setFrame({ level: current.current, pulse });
      if (pulse < 1) id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [value, ml, animate]);
  return frame;
}

export function GlassDrop({
  size,
  points,
  cup,
  ml,
  night,
  animate,
  onDrink,
  onMore,
}: {
  size: number;
  points: number;
  cup: number;
  ml: number;
  night: boolean;
  animate: boolean;
  onDrink: () => void;
  onMore: () => void;
}) {
  const { level, pulse } = useFill(Math.min(100, points) / 100, ml, animate);
  const scale = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  useEffect(() => {
    if (!animate) scale.value = 1;
  }, [animate, scale]);
  const y = level >= 1 ? 4 : 171 - level * 151;
  const wobble = Math.sin(pulse * 4 * Math.PI) * (1 - pulse) * 8;
  const spark = night ? '#C2E4FF' : '#FFDF93';
  const caustic = night ? '#87C9FF' : '#76FBFF';
  return (
    <Animated.View style={[{ width: size, height: (size * 210) / 260 }, pressStyle]}>
      <View pointerEvents="none" style={{ position: 'absolute', width: '100%', height: '100%' }}>
        <Svg width="100%" height="100%" viewBox="0 0 260 210">
          <Defs>
            <ClipPath id="flask">
              <Path d={outline} />
            </ClipPath>
            <LinearGradient id="rim" x1="0%" y1="0%" x2="100%" y2="80%">
              <Stop offset={0} stopColor="#B0F7FF" />
              <Stop offset={0.25} stopColor="#FFFFFF" />
              <Stop offset={0.45} stopColor="#83D5FF" />
              <Stop offset={0.72} stopColor="#FAFFFF" />
              <Stop offset={0.95} stopColor="#72B8E6" />
              <Stop offset={1} stopColor="#FFFAE9" />
            </LinearGradient>
            <LinearGradient id="fluid" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset={0} stopColor="#22E4FF" />
              <Stop offset={0.14} stopColor="#008CF0" />
              <Stop offset={0.5} stopColor="#0056B2" />
              <Stop offset={0.75} stopColor="#0096F4" />
              <Stop offset={0.94} stopColor="#33F3FF" />
              <Stop offset={1} stopColor="#CAFFFF" />
            </LinearGradient>
            <RadialGradient id="glass" cx="50%" cy="59%" r="56%">
              <Stop offset={0} stopColor="#0064AF" stopOpacity={0.36} />
              <Stop offset={0.55} stopColor="#018DCD" stopOpacity={0.43} />
              <Stop offset={0.81} stopColor="#94DFFF" stopOpacity={0.68} />
              <Stop offset={0.92} stopColor="#D7FBFF" stopOpacity={0.95} />
              <Stop offset={1} stopColor="#318CC2" stopOpacity={0.53} />
            </RadialGradient>
            <RadialGradient id="shade" cx="50%" cy="50%" r="50%">
              <Stop offset={0} stopColor="#00366D" stopOpacity={0.68} />
              <Stop offset={1} stopColor="#00366D" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id="shine" cx="50%" cy="50%" r="50%">
              <Stop offset={0} stopColor="white" />
              <Stop offset={0.34} stopColor={caustic} stopOpacity={0.88} />
              <Stop offset={1} stopColor="#00AEFF" stopOpacity="0" />
            </RadialGradient>
            <RadialGradient id="glint" cx="50%" cy="50%" r="50%">
              <Stop offset={0} stopColor="white" />
              <Stop offset={0.25} stopColor={spark} />
              <Stop offset={1} stopColor={spark} stopOpacity="0" />
            </RadialGradient>
            <LinearGradient id="ring">
              <Stop offset={0} stopColor={caustic} stopOpacity={0.04} />
              <Stop offset={0.18} stopColor={caustic} />
              <Stop offset={0.32} stopColor="#008FFF" stopOpacity={0.12} />
              <Stop offset={0.54} stopColor="white" />
              <Stop offset={0.74} stopColor="#00BAFF" stopOpacity={0.27} />
              <Stop offset={0.84} stopColor="white" />
              <Stop offset={1} stopColor={caustic} stopOpacity={0.06} />
            </LinearGradient>
          </Defs>
          <Ellipse cx="130" cy="163" rx="123" ry="26" fill="url(#shine)" opacity={0.47} />
          {[58, 76, 96, 121].map((r, i) => (
            <G key={r} fill="none" stroke="url(#ring)">
              <Ellipse cx="130" cy="162" rx={r} ry={r * 0.166} strokeWidth="4" opacity={0.13} />
              <Ellipse
                cx="130"
                cy="162"
                rx={r}
                ry={r * 0.166}
                strokeWidth={i === 1 ? 1.35 : 0.85}
                opacity={i === 3 ? 0.4 : 1}
              />
            </G>
          ))}
          {pulse < 1 && (
            <Ellipse
              cx="130"
              cy="162"
              rx={38 + 90 * pulse}
              ry={7 + 20 * pulse}
              fill="none"
              stroke="#BEFFFF"
              strokeWidth={2.4}
              opacity={1 - pulse}
            />
          )}
          <Ellipse cx="130" cy="175" rx="38" ry="23" fill="url(#shine)" opacity={0.42} />
          {[26, 13, 20, 9, 6].map((r, i) => (
            <Ellipse
              key={r}
              cx={130 + Math.sin(i * 4) * 4}
              cy={171 + i * 5}
              rx={r}
              ry="1.7"
              fill="url(#shine)"
              opacity={1 - i * 0.16}
            />
          ))}
          <Path
            d={outline}
            fill="url(#glass)"
            stroke="#55D9FF"
            strokeWidth="6"
            strokeLinejoin="round"
            strokeOpacity={0.22}
          />
          <G clipPath="url(#flask)">
            <Path d="M130 11Q125 42 100 63L78 83L85 63Z" fill="#FFF" opacity={0.36} />
            <Path d="M131 11Q149 70 179 76L199 120L198 51Z" fill="#DEF7FF" opacity={0.45} />
            <Path d="M130 17L142 62L159 78L165 81Z" fill="white" opacity={0.18} />
            {level > 0 && (
              <G>
                <Path
                  d={`M58 ${y + 2} Q92 ${y + 11 + wobble} 125 ${y - 3}T205 ${y}V178H58Z`}
                  fill="#06DBFF"
                  stroke="#B2FFFF"
                  strokeWidth="1.3"
                />
                <Path
                  d={`M58 ${y + 7} C98 ${y - 16 - wobble} 127 ${y + 13 + wobble} 158 ${y + 3} Q177 ${y - 2} 205 ${y + 6} V169H58Z`}
                  fill="url(#fluid)"
                  stroke="#DDFFFF"
                  strokeWidth="1.45"
                />
                <Path
                  d={`M70 ${y + 4} Q97 ${y - 4 - wobble / 2} 121 ${y + 2}T186 ${y + 2}`}
                  fill="none"
                  stroke="#FFF"
                  opacity={0.8}
                />
                {[
                  [88, 133, 2],
                  [95, 149, 1.3],
                  [111, 144, 1],
                  [155, 139, 1.4],
                  [173, 123, 1],
                  [148, 155, 1.6],
                  [80, 105, 1.2],
                  [159, 99, 1.6],
                  [126, 56, 1.8],
                ].map(([x, b, r]) =>
                  b > y + 8 ? (
                    <Circle key={x} cx={x} cy={b} r={r} fill="#BEFDFF" opacity={0.53} />
                  ) : null,
                )}
              </G>
            )}
            <Ellipse cx="130" cy="115" rx="65" ry="35" fill="url(#shade)" />
            <Path
              d="M130 12C111 59 63 76 79 131C59 89 103 60 130 12Z"
              fill="white"
              opacity={0.88}
            />
            <Path d="M130 13Q140 42 169 69Q154 61 130 13Z" fill="white" opacity={0.8} />
            <Path d="M183 90Q203 138 149 158Q185 136 183 90Z" fill="#C5FCFF" opacity={0.82} />
            <Path d="M71 109Q81 166 145 161Q72 174 71 109Z" fill="#FFF7DE" />
            <Path d="M91 138Q126 169 166 143Q129 180 91 138Z" fill="#BEFFFF" opacity={0.53} />
            <Path d="M82 95Q88 80 100 71Q87 94 82 95Z" fill="white" opacity={0.73} />
            <Ellipse cx="130" cy="161" rx="50" ry="18" fill="url(#shine)" />
          </G>
          <Path d={outline} fill="none" stroke="url(#rim)" strokeWidth="2" strokeLinejoin="round" />
          <Path
            d="M133 17Q153 44 165 54M83 146Q96 162 125 164M145 164Q178 158 189 127"
            fill="none"
            stroke="white"
            strokeWidth="1.8"
          />
          <Circle cx="92" cy="62" r="19" fill="url(#glint)" />
          <Path d="M76 78L90 61L105 45L94 62Z M87 50L93 60L97 74L91 64Z" fill="white" />
          <Ellipse cx="130" cy="165" rx="30" ry="7" fill="url(#shine)" />
          <Path
            d="M107 165L127 163L130 153L133 163L152 165L132 167L130 173L127 167Z"
            fill="white"
          />
        </Svg>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={'记一杯，增加 ' + cup + ' 毫升'}
        accessibilityHint="长按选择其他容量"
        onPressIn={() => {
          if (animate) scale.value = withTiming(0.925, { duration: 95 });
        }}
        onPressOut={() => {
          scale.value = animate ? withSpring(1, { stiffness: 320, damping: 16, mass: 0.65 }) : 1;
        }}
        onPress={onDrink}
        onLongPress={onMore}
        style={({ pressed }) => ({
          position: 'absolute',
          left: '24%',
          width: '52%',
          top: '4%',
          height: '77%',
          justifyContent: 'center',
          alignItems: 'center',
          borderRadius: size / 4,
          backgroundColor: pressed ? '#BBFAFF33' : 'transparent',
        })}
      >
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.1}
          adjustsFontSizeToFit
          style={{
            position: 'absolute',
            top: '55%',
            width: '88%',
            textAlign: 'center',
            color: 'white',
            fontSize: size * 0.089,
            fontWeight: '800',
            textShadowColor: '#004282',
            textShadowRadius: 6,
            textShadowOffset: { width: 0, height: 1 },
          }}
        >
          + {cup} ml
        </Text>
      </Pressable>
    </Animated.View>
  );
}
