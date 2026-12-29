import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Skia, SkiaPictureView } from '@shopify/react-native-skia';
import { glide, useTransition } from './PageTransition';

// Draw only a thin, feathered paper edge. The illustration stays in place behind
// it. No screen readback, repeated JS drawing or full-screen texture is needed.
const edge = 64;
export function brushEdge(color: string, height: number) {
  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording();
  const paint = Skia.Paint();
  paint.setColor(Skia.Color(color));
  paint.setAntiAlias(true);
  for (let layer = 0; layer < 12; layer++) {
    paint.setAlphaf(layer === 0 ? 1 : 0.32 - 0.021 * layer);
    const path = ['M-1 0'];
    for (let y = 0; y <= height + 2; y += 2) {
      const phase = layer * 0.21;
      const x =
        11 +
        layer * 3.8 +
        Math.sin(y * 0.051 + phase) * 4.6 +
        Math.cos(y * 0.18 - phase) * 2.4 +
        Math.sin(y * 0.77 + layer) * 1.6;
      path.push('L' + x.toFixed(1) + ' ' + y);
    }
    path.push('L-1 ' + (height + 2) + 'Z');
    const outline = Skia.Path.MakeFromSVGString(path.join(' '));
    if (outline) canvas.drawPath(outline, paint);
  }
  return recorder.finishRecordingAsPicture();
}

export default function InkReveal({ width, color }: { width: number; color: string }) {
  const { ink } = useTransition();
  const [played, setPlayed] = useState(!ink);
  const progress = useSharedValue(0);
  const picture = useMemo(() => {
    if (played || !ink) return;
    try {
      return brushEdge(color, Math.max(240, width));
    } catch {
      return;
    }
  }, [color, width, played, ink]);
  useEffect(() => {
    if (played) return;
    if (!ink || !picture) {
      setPlayed(true);
      return;
    }
    progress.value = withTiming(1, { duration: ink, easing: glide }, (done) => {
      if (done) scheduleOnRN(setPlayed, true);
    });
  }, [ink, picture, played, progress]);
  const sweep = useAnimatedStyle(() => ({
    transform: [{ translateX: -(width + edge) * progress.value }],
  }));
  if (played || !picture || !ink) return null;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, sweep]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: color }]} />
      <SkiaPictureView
        picture={picture}
        style={{ position: 'absolute', top: 0, bottom: 0, right: 1 - edge, width: edge }}
      />
    </Animated.View>
  );
}
