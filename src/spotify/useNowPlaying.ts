import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getAccessToken } from './auth';
import { diag } from '../debug/diag';
import { timing } from '../theme';

export type Track = {
  id: string;
  name: string;
  artist: string;
  albumArtUrl: string | null;
  isPlaying: boolean;
};

const ENDPOINT = 'https://api.spotify.com/v1/me/player/currently-playing';

async function fetchNowPlaying(): Promise<Track | null> {
  const token = await getAccessToken();
  if (!token) return null;

  const res = await fetch(ENDPOINT, { headers: { Authorization: `Bearer ${token}` } });
  // 204 = nothing playing. 202 = device waking up.
  if (res.status === 204 || res.status === 202) return null;
  if (!res.ok) throw new Error(`Spotify ${res.status}`);

  const json = await res.json();
  const item = json?.item;
  if (!item?.id) return null;

  const images: Array<{ url: string; width: number }> = item.album?.images ?? [];
  const largest = images.reduce<{ url: string; width: number } | null>(
    (best, img) => (!best || img.width > best.width ? img : best),
    null
  );

  return {
    id: item.id,
    name: item.name,
    artist: (item.artists ?? []).map((a: { name: string }) => a.name).join(', '),
    albumArtUrl: largest?.url ?? null,
    isPlaying: Boolean(json.is_playing),
  };
}

/**
 * Polls Spotify every 2s for display, but only reports a *changed* track once
 * it has been stable for 1s. Skipping through five songs fires one onTrackChange.
 */
export function useNowPlaying(enabled: boolean, onTrackChange: (track: Track) => void) {
  const [track, setTrack] = useState<Track | null>(null);
  const [error, setError] = useState<string | null>(null);

  const committedIdRef = useRef<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callbackRef = useRef(onTrackChange);
  callbackRef.current = onTrackChange;

  useEffect(() => {
    if (!enabled) {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      committedIdRef.current = null;
      return;
    }

    let cancelled = false;

    let ticks = 0;
    const tick = async () => {
      try {
        const next = await fetchNowPlaying();
        if (cancelled) return;
        setError(null);
        // Heartbeat every ~30s: proves polling continues while backgrounded.
        if (ticks++ % 15 === 0) diag(`spotify: poll ok (${AppState.currentState})`);
        setTrack(next);

        if (!next || next.id === committedIdRef.current) return;

        // New track ID. Restart the debounce so only the last skip lands.
        if (debounceRef.current) clearTimeout(debounceRef.current);
        debounceRef.current = setTimeout(() => {
          committedIdRef.current = next.id;
          callbackRef.current(next);
        }, timing.trackChangeDebounceMs);
      } catch (e) {
        diag(`spotify: poll failed (${AppState.currentState}): ${String(e)}`);
        if (!cancelled) setError(e instanceof Error ? e.message : 'Spotify unavailable');
      }
    };

    void tick();
    const interval = setInterval(tick, timing.pollMs);
    return () => {
      cancelled = true;
      clearInterval(interval);
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [enabled]);

  return { track, error };
}
