import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { diag, loadDiag } from '../debug/diag';
import { ledController, ConnectionStatus } from '../ble/LedController';
import { RGB, rgbToHex } from '../ble/protocol';
import { chooseColor, extractPalette, PalettePreference } from '../color/extractPalette';
import { Track, useNowPlaying } from '../spotify/useNowPlaying';
import { isLoggedIn, login as spotifyLogin, logout as spotifyLogout } from '../spotify/auth';
import { useBeatSync } from '../audio/useBeatSync';
import { useKeepAlive } from '../audio/useKeepAlive';
import { colors, timing } from '../theme';

export type Mode = 'spotify' | 'beat' | 'manual';
export type Scene = { id: string; name: string; color: RGB };

type Settings = {
  transitionMs: number;
  palettePreference: PalettePreference;
};

type AuraState = {
  status: ConnectionStatus;
  connectError: string | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;

  power: boolean;
  setPower: (on: boolean) => void;

  brightness: number;
  setBrightness: (v: number) => void;

  mode: Mode;
  setMode: (m: Mode) => void;

  /** The color currently on the strip (pre-brightness). */
  color: RGB;
  /** Sets color directly — used by the picker and scenes. Switches to manual mode. */
  setManualColor: (rgb: RGB) => void;
  /** Force the strip to power-cycle and repaint the current color. */
  resyncLights: () => void;

  /** Hex accent derived from album art; drives UI tinting. */
  accent: string;

  track: Track | null;
  spotifyError: string | null;
  spotifyLoggedIn: boolean;
  loginSpotify: () => Promise<void>;
  logoutSpotify: () => Promise<void>;

  /** True when beat mode is on but the mic permission was refused. */
  micDenied: boolean;

  scenes: Scene[];
  saveScene: (name: string) => Promise<void>;
  deleteScene: (id: string) => Promise<void>;

  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
};

const AuraContext = createContext<AuraState | null>(null);

const SETTINGS_KEY = 'aura.settings';
const SCENES_KEY = 'aura.scenes';

const DEFAULT_SETTINGS: Settings = {
  transitionMs: timing.transitionMs,
  palettePreference: 'vibrant',
};

export function AuraProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [connectError, setConnectError] = useState<string | null>(null);
  const [power, setPowerState] = useState(true);
  const [brightness, setBrightnessState] = useState(1);
  const [mode, setModeState] = useState<Mode>('spotify');
  const [color, setColor] = useState<RGB>({ r: 122, g: 122, b: 255 });
  const [accent, setAccent] = useState<string>(colors.defaultAccent);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [spotifyLoggedIn, setSpotifyLoggedIn] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => ledController.onStatusChange(setStatus), []);

  // Diagnostics: record foreground/background transitions.
  useEffect(() => {
    void loadDiag().then(() => diag('app: launched'));
    const sub = AppState.addEventListener('change', (s) => diag(`app: ${s}`));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    (async () => {
      const [s, sc] = await Promise.all([
        AsyncStorage.getItem(SETTINGS_KEY),
        AsyncStorage.getItem(SCENES_KEY),
      ]);
      if (s) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(s) });
      if (sc) setScenes(JSON.parse(sc));
      setSpotifyLoggedIn(await isLoggedIn());
    })();
    return () => ledController.destroy();
  }, []);

  const connect = useCallback(async () => {
    setConnectError(null);
    try {
      await ledController.connect();
    } catch (e) {
      setConnectError(e instanceof Error ? e.message : 'Connection failed');
    }
  }, []);

  const disconnect = useCallback(() => ledController.disconnect(), []);

  // Auto-connect on launch.
  useEffect(() => {
    void connect();
  }, [connect]);

  const applyColor = useCallback((rgb: RGB, fade: boolean) => {
    setColor(rgb);
    setAccent(rgbToHex(rgb));
    ledController.setColor(rgb, fade ? settingsRef.current.transitionMs : 0);
  }, []);

  // --- Spotify sync ---
  const onTrackChange = useCallback(
    async (track: Track) => {
      diag(`track: ${track.name} (${AppState.currentState})`);
      if (!track.albumArtUrl) {
        diag('track: no album art');
        return;
      }
      const started = Date.now();
      try {
        const palette = await extractPalette(track.albumArtUrl);
        const picked = chooseColor(palette, settingsRef.current.palettePreference);
        applyColor(picked, true);
        diag(`color: ${rgbToHex(picked)} after ${Date.now() - started}ms`);
      } catch (e) {
        diag(`color: extraction failed after ${Date.now() - started}ms: ${String(e)}`);
        console.warn('[color] extraction failed', e);
      }
    },
    [applyColor]
  );

  // Spotify sync polls over the network, so keep the app alive in the background.
  useKeepAlive(mode === 'spotify' && spotifyLoggedIn);

  const { track, error: spotifyError } = useNowPlaying(
    mode === 'spotify' && spotifyLoggedIn,
    onTrackChange
  );

  // Beat sync borrows whatever color is already active — Spotify's pick, a
  // scene, or the picker — and pulses that rather than inventing a hue.
  const { micDenied } = useBeatSync(mode === 'beat' && power, color);

  const loginSpotify = useCallback(async () => {
    const ok = await spotifyLogin();
    setSpotifyLoggedIn(ok);
  }, []);

  const logoutSpotify = useCallback(async () => {
    await spotifyLogout();
    setSpotifyLoggedIn(false);
    setModeState('manual');
  }, []);

  // --- controls ---
  const setPower = useCallback((on: boolean) => {
    setPowerState(on);
    ledController.setPower(on);
  }, []);

  const setBrightness = useCallback((v: number) => {
    setBrightnessState(v);
    ledController.setBrightness(v);
  }, []);

  const setMode = useCallback((m: Mode) => setModeState(m), []);

  const setManualColor = useCallback(
    (rgb: RGB) => {
      setModeState('manual');
      applyColor(rgb, true);
    },
    [applyColor]
  );

  const resyncLights = useCallback(() => {
    ledController.resyncLights(color);
  }, [color]);

  const persistScenes = useCallback(async (next: Scene[]) => {
    setScenes(next);
    await AsyncStorage.setItem(SCENES_KEY, JSON.stringify(next));
  }, []);

  const saveScene = useCallback(
    async (name: string) => {
      const next = [...scenes, { id: String(Date.now()), name, color }];
      await persistScenes(next);
    },
    [scenes, color, persistScenes]
  );

  const deleteScene = useCallback(
    async (id: string) => persistScenes(scenes.filter((s) => s.id !== id)),
    [scenes, persistScenes]
  );

  const updateSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const next = { ...settingsRef.current, ...patch };
      setSettings(next);
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    },
    []
  );

  const value = useMemo<AuraState>(
    () => ({
      status,
      connectError,
      connect,
      disconnect,
      power,
      setPower,
      brightness,
      setBrightness,
      mode,
      setMode,
      color,
      setManualColor,
      resyncLights,
      accent,
      track,
      spotifyError,
      spotifyLoggedIn,
      loginSpotify,
      logoutSpotify,
      micDenied,
      scenes,
      saveScene,
      deleteScene,
      settings,
      updateSettings,
    }),
    [
      status, connectError, connect, disconnect, power, setPower, brightness,
      setBrightness, mode, setMode, color, setManualColor, accent, track,
      spotifyError, spotifyLoggedIn, loginSpotify, logoutSpotify, micDenied,
      scenes, saveScene, deleteScene, settings, updateSettings,
    ]
  );

  return <AuraContext.Provider value={value}>{children}</AuraContext.Provider>;
}

export function useAura(): AuraState {
  const ctx = useContext(AuraContext);
  if (!ctx) throw new Error('useAura must be used inside AuraProvider');
  return ctx;
}
