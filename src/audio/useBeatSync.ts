import { useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import { Audio, InterruptionModeIOS } from 'expo-av';
import { beatDetector } from './BeatDetector';
import { ledController } from '../ble/LedController';
import { RGB } from '../ble/protocol';

const FRAME_MS = 40; // matches the BLE write floor — no point going faster
const DECAY = 0.86;
const FLOOR = 0.28; // the strip never fully drops out between hits

async function requestMic(): Promise<boolean> {
  if (Platform.OS === 'android') {
    const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    return res === PermissionsAndroid.RESULTS.GRANTED;
  }
  // expo-av owns the iOS mic permission prompt even though the stream doesn't.
  const { granted } = await Audio.requestPermissionsAsync();
  return granted;
}

/**
 * Pulses the strip on bass hits, using `baseColor` as the hue. The envelope
 * runs continuously and decays; each beat kicks it back up. Driving the LED
 * from a decaying envelope rather than beat events directly is what makes it
 * breathe instead of strobe.
 */
export function useBeatSync(enabled: boolean, baseColor: RGB) {
  const [denied, setDenied] = useState(false);
  const levelRef = useRef(FLOOR);
  const colorRef = useRef(baseColor);
  colorRef.current = baseColor;

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let envelope: ReturnType<typeof setInterval> | null = null;

    (async () => {
      const ok = await requestMic();
      if (cancelled) return;
      if (!ok) {
        setDenied(true);
        return;
      }
      setDenied(false);

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        // Without this, starting the mic ducks or stops the user's music —
        // which is the one thing beat sync must never do.
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        interruptionModeIOS: InterruptionModeIOS.MixWithOthers,
        shouldDuckAndroid: false,
      });
      if (cancelled) return;

      beatDetector.start(({ intensity }) => {
        levelRef.current = Math.max(levelRef.current, intensity);
      });

      envelope = setInterval(() => {
        const level = levelRef.current;
        const c = colorRef.current;
        ledController.setColor({ r: c.r * level, g: c.g * level, b: c.b * level }, 0);
        levelRef.current = Math.max(FLOOR, level * DECAY);
      }, FRAME_MS);
    })();

    return () => {
      cancelled = true;
      if (envelope) clearInterval(envelope);
      beatDetector.stop();
      levelRef.current = FLOOR;
      void Audio.setAudioModeAsync({ allowsRecordingIOS: false }).catch(() => {});
      // Leave the strip on the flat base color rather than mid-pulse.
      ledController.setColor(colorRef.current, 300);
    };
  }, [enabled]);

  return { micDenied: denied };
}
