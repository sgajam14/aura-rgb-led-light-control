import { useEffect } from 'react';
import { Audio, InterruptionModeIOS } from 'expo-av';
import { diag } from '../debug/diag';

/**
 * Keeps the app running in the background while `enabled` by looping an
 * inaudible sound. iOS suspends JS timers for backgrounded apps unless they
 * hold an active audio session (UIBackgroundModes already includes `audio`).
 * MixWithOthers means this never pauses or ducks the user's Spotify.
 */
export function useKeepAlive(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let sound: Audio.Sound | null = null;

    (async () => {
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
          staysActiveInBackground: true,
          interruptionModeIOS: InterruptionModeIOS.MixWithOthers,
          shouldDuckAndroid: false,
        });
        const created = await Audio.Sound.createAsync(
          require('../assets/silence.wav'),
          { isLooping: true, shouldPlay: true, volume: 1 }
        );
        if (cancelled) {
          await created.sound.unloadAsync();
          return;
        }
        sound = created.sound;
        diag('keepalive: silent loop playing');
      } catch (e) {
        diag(`keepalive: failed to start: ${String(e)}`);
        console.warn('[keepalive] could not start silent loop', e);
      }
    })();

    return () => {
      cancelled = true;
      diag('keepalive: stopped');
      void sound?.unloadAsync().catch(() => {});
    };
  }, [enabled]);
}
