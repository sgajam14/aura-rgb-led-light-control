import LiveAudioStream from 'react-native-live-audio-stream';
import { toByteArray } from 'base64-js';
import { hann, magnitudeSpectrum } from './fft';

const SAMPLE_RATE = 16000;
const FRAME = 1024; // ~64ms window, ~15.6 Hz per bin
const HOP = 512; // 50% overlap -> an analysis every ~32ms
const HISTORY_FRAMES = 64; // ~2s of flux history for the moving average

// Kick/808 band. Phone mics roll off hard below ~80 Hz, so the click and
// harmonics up to ~250 Hz carry most of what the mic actually hears. Skip the
// bins under ~40 Hz (DC offset and rumble, not music).
const BASS_LO = Math.ceil((40 * FRAME) / SAMPLE_RATE);
const BASS_HI = Math.floor((250 * FRAME) / SAMPLE_RATE);
// Log compression so one loud bin can't dominate the flux sum.
const COMPRESS = 100;
// Floor on the flux average. Without it a steady tone or room hiss has a
// near-zero average, so tiny jitter looks like a many-times-average "hit".
// Kicks measured ~65-100 against ~2-10 for steady bass/noise in synthetic tests.
// Lower this if quiet music never triggers; raise it if hiss does.
const FLUX_FLOOR = 3;

export type BeatEvent = { intensity: number };

/**
 * Detects onsets from bass spectral flux: the half-wave-rectified rise in
 * (log-compressed) bass bin energy between overlapping frames, compared against
 * a moving average of recent flux. Flux responds to attacks, so sustained bass
 * notes don't keep re-triggering the way a raw energy ratio does. Absolute thresholds don't survive a car — road
 * noise, volume changes, and windows-down all shift the floor. A ratio against
 * the local average adapts to all of it.
 */
export class BeatDetector {
  private history: number[] = [];
  private prevBins = new Float32Array(BASS_HI - BASS_LO + 1);
  private havePrev = false;
  private carry = new Float32Array(0);
  private running = false;
  private lastBeatAt = 0;
  private listener: ((e: BeatEvent) => void) | null = null;

  /** How far above the local average an onset must be. 1.0 = every frame fires. */
  sensitivity = 1.8;
  /** Fastest plausible beat, ~300 BPM. Blocks double-triggers on one kick. */
  minIntervalMs = 200;

  start(onBeat: (e: BeatEvent) => void) {
    if (this.running) return;
    this.listener = onBeat;
    this.running = true;
    this.history = [];
    this.havePrev = false;
    this.carry = new Float32Array(0);

    LiveAudioStream.init({
      sampleRate: SAMPLE_RATE,
      channels: 1,
      bitsPerSample: 16,
      audioSource: 6, // VOICE_RECOGNITION on Android; ignored on iOS
      bufferSize: 4096,
      wavFile: '',
    });

    LiveAudioStream.on('data', (base64: string) => this.onChunk(base64));
    LiveAudioStream.start();
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    this.listener = null;
    try {
      LiveAudioStream.stop();
    } catch {
      // stream already torn down
    }
  }

  private onChunk(base64: string) {
    if (!this.running) return;

    const bytes = toByteArray(base64);
    const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);

    // Chunk sizes don't line up with FFT frames, so carry the remainder.
    const merged = new Float32Array(this.carry.length + pcm.length);
    merged.set(this.carry, 0);
    for (let i = 0; i < pcm.length; i++) merged[this.carry.length + i] = pcm[i] / 32768;

    let offset = 0;
    while (offset + FRAME <= merged.length) {
      this.analyze(merged.slice(offset, offset + FRAME));
      offset += HOP;
    }
    this.carry = merged.slice(offset);
  }

  private analyze(frame: Float32Array) {
    const spectrum = magnitudeSpectrum(hann(frame));

    let energy = 0; // linear level, used only for the silence gate
    let flux = 0;
    for (let i = BASS_LO; i <= BASS_HI; i++) {
      energy += spectrum[i];
      const v = Math.log1p(spectrum[i] * COMPRESS);
      const k = i - BASS_LO;
      if (this.havePrev) flux += Math.max(0, v - this.prevBins[k]);
      this.prevBins[k] = v;
    }
    energy /= BASS_HI - BASS_LO + 1;
    if (!this.havePrev) {
      this.havePrev = true;
      return;
    }

    this.history.push(flux);
    if (this.history.length > HISTORY_FRAMES) this.history.shift();

    // Don't fire until there's enough history to have a meaningful average.
    if (this.history.length < HISTORY_FRAMES / 2) return;

    // Silence: a moving average of near-zero makes any blip look like a beat.
    if (energy < 0.0015) return;
    const avg = Math.max(
      FLUX_FLOOR,
      this.history.reduce((a, b) => a + b, 0) / this.history.length
    );

    const ratio = flux / avg;
    if (ratio < this.sensitivity) return;

    const now = Date.now();
    if (now - this.lastBeatAt < this.minIntervalMs) return;
    this.lastBeatAt = now;

    // Map ratio onto 0..1 — a hit at 3.5x the average flux is a full-strength pulse.
    const intensity = Math.min(1, (ratio - this.sensitivity) / (3.5 - this.sensitivity));
    this.listener?.({ intensity: 0.35 + intensity * 0.65 });
  }
}

export const beatDetector = new BeatDetector();
