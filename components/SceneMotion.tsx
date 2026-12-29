import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { createVisit } from '../utils/foxVisit';
import { createVisitor } from './scene/Visitor';
import { createDayFlight } from '../utils/dayFlight';
import { createSwarm, createYellowButterfly } from './scene/YellowButterfly';
import { createFox, foxPart } from '../utils/fox';
import { createFoxPainter } from './scene/Fox';
import { loadData, Skia, SkiaPictureView, type SkPicture } from '@shopify/react-native-skia';
import { useSound } from '../hooks/Sound';
import type { Splash } from '../hooks/Motion';
import { fps, pushWave, sceneCoordinates, type Mode } from '../utils/motion';
import { artFrame } from './Lagoon';
import { createPainter, newScene } from './scene/Waterlight';

import type { Atmosphere } from '../utils/environment';
export type MotionProps = {
  climate?: Atmosphere;
  width: number;
  height: number;
  night: boolean;
  stage: number;
  mode: Mode;
  startY: number;
  splash?: Splash;
  exit?: () => void;
  pet?: () => void;
};

// A single clock for the whole overlay. Never rerender Home or write to the
// drinking store from an animation frame. In eco mode the timer fully drains.
function createScene(
  width: number,
  height: number,
  night: boolean,
  stage: number,
  mode: Mode,
  quiet: { current: boolean },
  weather?: { current?: Atmosphere },
) {
  const artwork = artFrame(width, height);
  const { scale, left, top } = sceneCoordinates(artwork);
  const artScale = artwork.width / 899;
  const partAt = (x: number, y: number) =>
    foxPart(night, (x - artwork.left) / artScale, (y - artwork.top) / artScale);
  const fox = createFox(night, mode);
  const visit = createVisit(night, mode);
  let renderVisit: ReturnType<typeof createVisitor> | undefined;
  const flight = night ? undefined : createDayFlight(mode);
  let swarm = night || mode === 'eco' ? undefined : createSwarm(stage, mode === 'soft');
  let drawYellow: ReturnType<typeof createYellowButterfly> | undefined;
  let following = false;
  let renderFox: ReturnType<typeof createFoxPainter> | undefined;
  let petting = false,
    deadline = 0,
    landing = -1;
  async function loadArt(valid: () => boolean) {
    const decode = Skia.Image.MakeImageFromEncoded.bind(Skia.Image);
    const [art, plate] = await Promise.all([
      loadData(
        night ? require('../assets/oasis-night.png') : require('../assets/oasis-day.png'),
        decode,
      ),
      loadData(
        night ? require('../assets/ledge-night.png') : require('../assets/ledge-day.png'),
        decode,
      ),
    ]);
    if (art && plate && valid()) {
      renderFox = createFoxPainter(night, art, plate);
      if (!night) drawYellow = createYellowButterfly(plate);
      if (mode !== 'natural' && mode !== 'soft') return;
      const [sheet, wings] = await Promise.all([
        loadData(
          night ? require('../assets/visit-night.png') : require('../assets/visit-day.png'),
          decode,
        ),
        night ? null : loadData(require('../assets/visit-wings.png'), decode),
      ]);
      if (!valid() || !sheet) return;
      if (wings) drawYellow = createYellowButterfly(plate, wings);
      renderVisit = createVisitor(night, sheet, plate);
    }
  }
  const painter = createPainter(night, stage, mode === 'soft' || mode === 'eco', quiet);
  const state = newScene();
  const start = performance.now();
  const now = () => (performance.now() - start) / 1000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let present: ((p: SkPicture) => void) | undefined;
  let until = -1,
    lastAction = 0,
    lastWave = -1,
    previousTap = -1,
    previousX = 0,
    previousY = 0;
  let startX = 0,
    startY = 0,
    dist = 0;

  const recorder = Skia.PictureRecorder();
  let listenAt = 18;
  const ambient = mode !== 'eco';
  function frame() {
    if (!present) return;
    const t = now();
    const { finger } = state;
    const interactive = t < until || finger.held;
    if (landing >= 0 && t >= landing) {
      if (t - landing < 0.25) fox.water(t, 0, 0, true);
      landing = -1;
    }
    const air = weather?.current,
      wet = (air?.rain ?? 0) > 0.08;
    if (ambient && wet && t >= listenAt && !petting && !interactive) {
      fox.water(t, 184, 344);
      listenAt = t + 25 + Math.random() * 22;
    }
    const visitTime =
      renderVisit && (!wet || night) ? visit.tick(t, petting || following) : undefined;
    const butterfly = wet ? undefined : drawYellow && flight?.tick(t, visitTime);
    const pose = fox.tick(t, butterfly);
    const baseRate = fps(
      mode,
      interactive ||
        visitTime !== undefined ||
        (ambient && (fox.active(t) || (!wet && !!flight?.active(t)))),
      t - lastAction,
    );
    const rate = wet && mode === 'natural' ? Math.max(13, baseRate) : baseRate;
    const c = recorder.beginRecording();
    if (rate) {
      if (
        !petting &&
        !following &&
        finger.held &&
        t - lastWave > 0.72 &&
        painter.water(finger.x, finger.y)
      ) {
        pushWave(state.waves, {
          x: finger.x,
          y: finger.y,
          born: t,
          strength: 0.48,
          fast: false,
        });
        lastWave = t;
      }
      state.waves = state.waves.filter((w) => t - w.born < 1.72);
      state.drinks = state.drinks.filter((d) => t - d.born < (d.step ? 3.45 : 2.4));
      state.sky = state.sky.filter((s) => t - s.at < 0.6);
      if (renderFox) {
        const count = c.save();
        try {
          c.translate(artwork.left, artwork.top);
          c.scale(artScale, artScale);
          if (butterfly) drawYellow?.clear(c);
          if (visitTime !== undefined && renderVisit) renderVisit(c, visitTime);
          else renderFox(c, pose);
        } catch {
          // The intact stationary fox is always present on the underlying Pond.
          if (visitTime !== undefined) renderVisit = undefined;
          else renderFox = undefined;
        } finally {
          c.restoreToCount(count);
        }
      }
      if (!wet && (swarm || (drawYellow && butterfly))) {
        const count = c.save();
        try {
          c.translate(artwork.left, artwork.top);
          c.scale(artScale, artScale);
          if ((air?.cloud ?? 0) < 0.73) swarm?.(c, t);
          if (butterfly) {
            if (!renderFox) drawYellow?.clear(c);
            drawYellow?.draw(c, butterfly, visitTime);
          }
        } catch {
          // Keep touch handling and the original butterfly if the overlay fails.
          drawYellow = undefined;
          swarm = undefined;
        } finally {
          c.restoreToCount(count);
        }
      }
      c.translate(left, top);
      c.scale(scale, scale);
      painter.draw(c, t, state, ambient, fox.light, air);
    }
    present(recorder.finishRecordingAsPicture());
    if (rate) {
      // Keep the next deadline on the frame grid despite timer jitter. Skip late frames.
      const step = 1 / rate;
      deadline = deadline > t || t - deadline > step * 0.75 ? t + step : deadline + step;
      timer = setTimeout(frame, Math.max(6, (deadline - now()) * 1000));
    }
  }
  function wake(duration: number) {
    const t = now();
    lastAction = t;
    const sleeping = t >= until;
    until = Math.max(until, t + duration);
    if (sleeping) {
      clearTimeout(timer);
      frame();
    }
  }
  function begin(px: number, py: number, pet?: () => void, exit?: () => void, sound?: () => void) {
    const x = (px - left) / scale,
      y = (py - top) / scale,
      t = now();
    startX = x;
    startY = y;
    dist = 0;
    state.finger = { x, y, start: t, held: true };
    const water = painter.water(x, y);
    const part = exit ? partAt(px, py) : undefined;
    petting = !!part;
    following = !!(
      !part &&
      (weather?.current?.rain ?? 0) <= 0.08 &&
      drawYellow &&
      flight?.tap(t, (px - artwork.left) / artScale, (py - artwork.top) / artScale)
    );
    if (following) {
      previousTap = -1;
      wake(2.7);
      return;
    }
    const moon = night && Math.hypot(x - 266, y - 125) < 26;
    const foam = Math.hypot(x - 115, y - 269) < 32;
    const flower = (x < 59 || x > 302) && y > 360 && y < 518;
    if (part) {
      if (part === 'body') visit.invite(t);
      if (fox.touch(part, t)) {
        state.petAt = t;
        pet?.();
      }
    } else if (water) {
      sound?.();
      fox.water(t, x, y);
      pushWave(state.waves, { x, y, born: t, strength: 1, fast: false });
      lastWave = t;
    } else if (moon) state.moonAt = t;
    else if (foam) state.foamAt = t;
    else if (flower) state.flowersAt = t;
    else if (exit && t - previousTap < 0.32 && Math.hypot(x - previousX, y - previousY) < 28) {
      previousTap = -1;
      exit();
      return;
    }
    previousTap = !exit || water || moon || part || flower || foam ? -1 : t;
    previousX = x;
    previousY = y;
    wake(3.4);
  }
  function move(px: number, py: number) {
    const f = state.finger;
    if (!f.held) return;
    const x = (px - left) / scale,
      y = (py - top) / scale,
      t = now();
    dist += Math.hypot(x - f.x, y - f.y);
    if (Math.hypot(x - startX, y - startY) > 16) previousTap = -1;
    if (following) return;
    if (petting) {
      fox.stroke(t, dist, partAt(px, py));
      f.x = x;
      f.y = y;
      return;
    }
    if (dist > 9 && t - lastWave > 0.073 && painter.water(x, y)) {
      fox.water(t, x, y);
      const fast = dist / (t - lastWave) > 280;
      pushWave(state.waves, { x, y, born: t, strength: fast ? 0.59 : 0.4, fast });
      dist = 0;
      lastWave = t;
    }
    if (
      night &&
      x > 236 &&
      y < 147 &&
      (!state.sky.length || t - state.sky[state.sky.length - 1].at > 0.029)
    ) {
      state.sky.push({ x, y, at: t });
    }
    f.x = x;
    f.y = y;
  }
  function release() {
    if (!state.finger.held) return;
    state.finger.held = false;
    following = false;
    if (petting) {
      fox.release(now());
      petting = false;
    }
    wake(2.7);
  }
  function drink(event: Splash, py: number) {
    const t = now();
    // Rapid cups remain separate records. Limit simultaneous trails and keep
    // the most recent crossed milestone visible.
    if (event.step) state.drinks.forEach((d) => (d.step = 0));
    if (state.drinks.length >= 3) state.drinks.splice(state.drinks[0].step ? 1 : 0, 1);
    state.drinks.push({
      born: t,
      x: 143 + Math.sin(event.id * 2) * 18,
      y: 359 + 6 * Math.cos(event.id),
      startY: (py - top) / scale,
      step: event.step,
    });
    if (!night && landing < 0) landing = t + 0.65;
    wake(event.step ? 3.55 : 2.45);
  }
  function connect(render: (p: SkPicture) => void) {
    present = render;
    let connected = true;
    void loadArt(() => connected).catch(() => {
      /* Keep the static painting on image load failure. */
    });
    frame();
    return () => {
      clearTimeout(timer);
      connected = false;
      present = undefined;
    };
  }
  return { begin, move, release, drink, connect };
}

const displayed = new WeakSet<Splash>();
export default function SceneMotion({
  width,
  height,
  night,
  stage,
  mode,
  startY,
  splash,
  exit,
  pet,
  climate,
}: MotionProps) {
  const { effect } = useSound();
  const quiet = !!exit;
  const full = useRef(quiet);
  const weather = useRef(climate);
  useEffect(() => {
    full.current = quiet;
    weather.current = climate;
  }, [climate, quiet]);
  const scene = useMemo(
    () => createScene(width, height, night, stage, mode, full, weather),
    [width, height, night, stage, mode],
  );
  const [picture, setPicture] = useState<SkPicture>();

  useEffect(() => scene.connect(setPicture), [scene]);
  useEffect(() => {
    if (splash && !displayed.has(splash) && Date.now() - splash.at < 650) {
      displayed.add(splash);
      scene.drink(splash, startY);
    }
  }, [scene, splash, startY]);
  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .maxPointers(1)
        .runOnJS(true)
        .hitSlop({ left: quiet ? 0 : -25 })
        .onBegin((e) => scene.begin(e.x, e.y, pet, exit, () => effect('ripple')))
        .onUpdate((e) => scene.move(e.x, e.y))
        .onFinalize(() => scene.release()),
    [scene, quiet, pet, exit, effect],
  );
  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false} style={StyleSheet.absoluteFill}>
        <SkiaPictureView pointerEvents="none" style={StyleSheet.absoluteFill} picture={picture} />
      </View>
    </GestureDetector>
  );
}
