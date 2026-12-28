import React from 'react';
import { Image, StyleSheet } from 'react-native';
import type { Atmosphere } from '../utils/environment';
export default function ClimatePlate({ scene }: { scene: Atmosphere; width: number }) {
  const image =
    scene.phase === 'night'
      ? undefined
      : scene.cloud > 0.7
        ? require('../assets/oasis-cloud.webp')
        : scene.phase === 'dawn'
          ? require('../assets/oasis-dawn.webp')
          : scene.phase === 'dusk'
            ? require('../assets/oasis-dusk.webp')
            : undefined;
  return image ? (
    <Image source={image} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />
  ) : null;
}
