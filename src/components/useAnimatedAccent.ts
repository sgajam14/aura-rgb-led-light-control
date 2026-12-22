import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';

/**
 * Interpolates between the previous and next accent hex. Returns an animated
 * color you can drop straight into a style. Colors snapping instantly is the
 * single thing that makes an LED app feel cheap, so nothing sets color directly.
 */
export function useAnimatedAccent(accent: string, durationMs: number) {
  const progress = useRef(new Animated.Value(1)).current;
  const from = useRef(accent);
  const to = useRef(accent);

  useEffect(() => {
    if (accent === to.current) return;
    from.current = to.current;
    to.current = accent;
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: durationMs,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false, // color interpolation is not native-driver safe
    }).start();
  }, [accent, durationMs, progress]);

  return progress.interpolate({
    inputRange: [0, 1],
    outputRange: [from.current, to.current],
  });
}
