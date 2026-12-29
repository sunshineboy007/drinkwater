import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Keyboard } from 'react-native';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { easeOut, glide } from './PageTransition';

// Keep the outgoing view alive until its last frame. A change in power/accessibility
// settings or an interrupted app session must never leave a touch-blocking overlay.
export function usePresentation(
  visible: boolean,
  onDismiss: () => void,
  enter: number,
  exit: number,
  direct = false,
) {
  const progress = useSharedValue(visible && (!enter || direct) ? 1 : 0);
  const [closing, setClosing] = useState(false);
  const callback = useRef(onDismiss);
  const requested = useRef(false);
  const generation = useRef(0);
  useLayoutEffect(() => {
    callback.current = onDismiss;
  });
  const finish = useCallback((id: number) => {
    if (id !== generation.current || !requested.current) return;
    generation.current++;
    callback.current();
  }, []);
  const dismiss = useCallback(() => {
    if (requested.current) return;
    requested.current = true;
    Keyboard.dismiss();
    setClosing(true);
  }, []);

  useLayoutEffect(() => {
    const id = ++generation.current;
    if (!visible) {
      requested.current = false;
      setClosing(false);
      progress.value = 0;
    } else if (closing) {
      if (!exit) finish(id);
      else
        progress.value = withTiming(0, { duration: exit, easing: glide }, (done) => {
          if (done) scheduleOnRN(finish, id);
        });
    } else if (direct || !enter) {
      progress.value = 1;
    } else {
      progress.value = withTiming(1, { duration: enter, easing: easeOut });
    }
    return () => {
      generation.current++;
    };
  }, [visible, closing, direct, enter, exit, finish, progress]);
  return { progress, closing, dismiss };
}
