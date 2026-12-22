# Aura

Controls the `LEDCAR-01-7003` strip over BLE and syncs it to music — either from
Spotify's album art or live off the mic.

## Setup

1. `npm install`
2. Create an app at [developer.spotify.com](https://developer.spotify.com/dashboard),
   add `aura://callback` as a redirect URI, paste the client ID into
   `SPOTIFY_CLIENT_ID` in `src/spotify/auth.ts`.
3. `npx expo prebuild --clean` — BLE and the mic stream need native code, so this
   can't run in Expo Go.
4. `npx expo run:ios --device`

## TestFlight

```
eas build --profile production --platform ios
eas submit --platform ios
```

Needs a paid Apple Developer account. Internal testers skip review.

## Structure

```
App.tsx                       navigation, providers
src/theme/                    color, type, spacing, timing tokens
src/ble/protocol.ts           UUIDs, command encoding, RGB helpers
src/ble/LedController.ts      scan, connect, write queue, color fades
src/spotify/auth.ts           PKCE OAuth, token refresh
src/spotify/useNowPlaying.ts  2s poll, track-change debounce
src/color/extractPalette.ts   album art -> Vibrant palette
src/color/convert.ts          HSV <-> RGB
src/audio/fft.ts              radix-2 FFT + Hann window
src/audio/BeatDetector.ts     mic PCM -> bass-band onset detection
src/audio/useBeatSync.ts      beat -> LED pulse envelope
src/state/AuraContext.tsx     all app state
src/screens/                  Home, Picker, Scenes, Settings
```

## Protocol notes

| | |
|---|---|
| Device | `LEDCAR-01-7003` |
| Service | `FFE0` |
| Characteristic | `FFE1` |
| Write | Without response |
| Color | `7e000503{R}{G}{B}00ef` |

Only the color opcode (`0x03`) is known. Brightness scales RGB in the app;
power-off writes black. If you sniff real opcodes, swap `applyBrightness` in
`protocol.ts` and `setPower` in `LedController.ts`.

Writes are throttled to one per 40ms and coalesced — these serial-bridge modules
drop frames if you outrun them.

## Substitutions from the original spec

- **`node-vibrant` → `@vibrant/quantizer-mmcq` + `@vibrant/generator-default`.**
  node-vibrant's entry point rasterizes through a DOM canvas, which RN doesn't
  have. Same quantizer and generator underneath, fed by `jpeg-js`.
- **`react-native-track-player` → `react-native-live-audio-stream`.**
  track-player controls playback; it can't read the mic. Beat sync needs raw PCM.

## Tuning beat sync

`src/audio/BeatDetector.ts`:
- `sensitivity` (1.45) — how far above the local average an onset must be. Lower
  = more triggers. Road noise is the thing to tune against.
- `minIntervalMs` (200) — blocks double-triggers on a single kick.

`src/audio/useBeatSync.ts`:
- `DECAY` (0.86) and `FLOOR` (0.28) — how fast a pulse falls off and how dark it
  gets between hits.

## Shipping to TestFlight

See `TESTFLIGHT.md`.
