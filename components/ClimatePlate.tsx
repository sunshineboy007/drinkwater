import React, { useMemo, useRef, useState, useEffect } from 'react';
import { StyleSheet } from 'react-native';
import {
  Skia,
  SkiaPictureView,
  loadData,
  type SkImage,
  type SkPicture,
} from '@shopify/react-native-skia';
import type { Atmosphere } from '../utils/environment';
import { drawClimate, layers, type Plate } from './scene/ClimateArt';
const sources = {
  dawn: require('../assets/oasis-dawn.webp'),
  dusk: require('../assets/oasis-dusk.webp'),
  cloud: require('../assets/oasis-cloud.webp'),
  day: require('../assets/oasis-day.png'),
  night: require('../assets/oasis-night.png'),
  ledge: require('../assets/ledge-day.png'),
};
type Images = Partial<Record<Plate, SkImage>>;
export default function ClimatePlate({ scene, width }: { scene: Atmosphere; width: number }) {
  const key = layers(scene).join(',');
  const cache = useRef<Images>({});
  const [ready, set] = useState<{ images: Images; key: string }>({ images: {}, key: '' });
  useEffect(() => {
    if (!key) {
      cache.current = {};
      set((old) => (old.key ? { images: {}, key: '' } : old));
      return;
    }
    let alive = true;
    const images: Images = {};
    async function load() {
      const names = key ? (key.split(',') as Plate[]) : [];
      await Promise.all(
        names.map(async (name) => {
          const img =
            cache.current[name] ??
            (await loadData(sources[name], Skia.Image.MakeImageFromEncoded.bind(Skia.Image)));
          if (!img) throw Error('场景图片不可用');
          images[name] = img;
        }),
      );
      if (!alive) return;
      cache.current = images;
      set({ images, key });
    }
    void load().catch(() => {
      if (alive) set({ images: {}, key: '' });
    });
    return () => {
      alive = false;
    };
  }, [key]);
  // Hold the last painted sky during asynchronous cloud/ledge loads.
  // Never carry a standing fox into a frame with the sleeping pose.
  type Previous = { night: boolean; width: number; picture: SkPicture } | null;
  const picture = useMemo(() => {
    if (!key || ready.key !== key) return;
    try {
      const recorder = Skia.PictureRecorder(),
        c = recorder.beginRecording();
      c.scale(width / 899, width / 899);
      drawClimate(c, scene, ready.images);
      return recorder.finishRecordingAsPicture();
    } catch {
      return undefined;
    }
  }, [key, ready, scene, width]);
  const night = scene.phase === 'night';
  const [last, remember] = useState<Previous>(null);
  useEffect(() => {
    if (picture) remember({ night, width, picture });
    else if (!key || !ready.key || ready.key === key) remember(null);
  }, [night, picture, width, key, ready.key]);
  const painted =
    picture ??
    (key && ready.key && ready.key !== key && last?.night === night && last.width === width
      ? last.picture
      : undefined);
  return painted ? (
    <SkiaPictureView pointerEvents="none" style={StyleSheet.absoluteFill} picture={painted} />
  ) : null;
}
