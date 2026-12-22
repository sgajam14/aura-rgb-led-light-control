import { BleManager, Device, State, Subscription } from 'react-native-ble-plx';
import {
  CHARACTERISTIC_UUID,
  DEVICE_NAME,
  RGB,
  SERVICE_UUID,
  brightnessCommand,
  colorCommand,
  hexToBase64,
  lerp,
  powerCommand,
} from './protocol';
import { diag } from '../debug/diag';

export type ConnectionStatus = 'idle' | 'scanning' | 'connecting' | 'connected' | 'disconnected';

type Listener = (status: ConnectionStatus) => void;

// These HM-10 style modules drop writes if you push faster than they can drain
// their serial buffer. 40ms is the fastest that held up reliably.
const MIN_WRITE_INTERVAL_MS = 40;
const FADE_FRAME_MS = 50;

export class LedController {
  private manager = new BleManager();
  private device: Device | null = null;
  private disconnectSub: Subscription | null = null;
  private status: ConnectionStatus = 'idle';
  private listeners = new Set<Listener>();

  private lastWriteAt = 0;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  private fadeTimer: ReturnType<typeof setInterval> | null = null;
  private currentColor: RGB = { r:0, g:0, b:0 };
  private brightness = 1;
  private powered = true;

  // ---- status ----

  onStatusChange(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.status);
    return () => this.listeners.delete(fn);
  }

  private setStatus(s: ConnectionStatus) {
    if (s !== this.status) diag(`ble: ${s}`);
    this.status = s;
    this.listeners.forEach((fn) => fn(s));
  }

  getStatus() {
    return this.status;
  }

  getColor(): RGB {
    return this.currentColor;
  }

  // ---- connection ----

  async waitForPoweredOn(): Promise<void> {
    const state = await this.manager.state();
    if (state === State.PoweredOn) return;
    return new Promise((resolve) => {
      const sub = this.manager.onStateChange((s) => {
        if (s === State.PoweredOn) {
          sub.remove();
          resolve();
        }
      }, true);
    });
  }

  /** Scans for the strip by advertised name and connects. Resolves once ready to write. */
  async connect(timeoutMs = 15000): Promise<void> {
    if (this.status === 'connected' || this.status === 'connecting') return;
    await this.waitForPoweredOn();
    this.setStatus('scanning');

    const device = await new Promise<Device>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.manager.stopDeviceScan();
        reject(new Error(`Couldn't find ${DEVICE_NAME}. Turn the strip on and try again.`));
      }, timeoutMs);

      this.manager.startDeviceScan(null, { allowDuplicates: false }, (error, d) => {
        if (error) {
          clearTimeout(timer);
          this.manager.stopDeviceScan();
          reject(error);
          return;
        }
        const name = d?.name ?? d?.localName;
        if (name === DEVICE_NAME) {
          clearTimeout(timer);
          this.manager.stopDeviceScan();
          resolve(d!);
        }
      });
    });

    this.setStatus('connecting');
    this.device = await device.connect({ requestMTU: 64 });
    await this.device.discoverAllServicesAndCharacteristics();

    this.disconnectSub?.remove();
    this.disconnectSub = this.device.onDisconnected(() => {
      this.device = null;
      this.setStatus('disconnected');
    });

    this.setStatus('connected');
    // Push whatever state the app already thinks is active.
    await this.pushCurrent();
  }

  async disconnect(): Promise<void> {
    this.stopFade();
    this.disconnectSub?.remove();
    this.disconnectSub = null;
    if (this.device) {
      try {
        await this.device.cancelConnection();
      } catch {
        // already gone
      }
    }
    this.device = null;
    this.setStatus('disconnected');
  }

  destroy() {
    this.stopFade();
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.disconnectSub?.remove();
    this.manager.destroy();
  }

  // ---- writing ----

  /**
   * Two kinds of traffic share the link:
   *  - color frames, where only the newest value matters (a fast fade should
   *    collapse stale frames rather than back them up);
   *  - one-shot commands (power/brightness/mode) that must never be dropped.
   * We coalesce color to a single pending frame but queue one-shots in order,
   * draining both on the same throttled clock so we never outrun the module.
   */
  private pendingColor: string | null = null;
  private oneShots: string[] = [];

  private queueColor(hex: string) {
    this.pendingColor = hex;
    this.scheduleFlush();
  }

  private queueOneShot(hex: string) {
    this.oneShots.push(hex);
    this.scheduleFlush();
  }

  private scheduleFlush() {
    if (this.flushTimer) return;
    const wait = Math.max(0, MIN_WRITE_INTERVAL_MS - (Date.now() - this.lastWriteAt));
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flushNext();
    }, wait);
  }

  private nextFrame(): string | null {
    // One-shots first — losing a power-off to a color fade would be bad.
    if (this.oneShots.length) return this.oneShots.shift()!;
    if (this.pendingColor) {
      const hex = this.pendingColor;
      this.pendingColor = null;
      return hex;
    }
    return null;
  }

  private async flushNext() {
    const hex = this.nextFrame();
    if (hex && this.device) {
      this.lastWriteAt = Date.now();
      try {
        await this.device.writeCharacteristicWithoutResponseForService(
          SERVICE_UUID,
          CHARACTERISTIC_UUID,
          hexToBase64(hex)
        );
      } catch (e) {
        // A failed write means the link dropped; onDisconnected handles status.
        diag(`ble: write failed: ${String(e)}`);
        console.warn('[ble] write failed', e);
      }
    }
    if (this.oneShots.length || this.pendingColor) this.scheduleFlush();
  }

  /**
   * Writes a color across the whole car, no fade. Brightness and power are
   * separate hardware commands now, so the raw color goes out unscaled.
   */
  private writeColorNow(rgb: RGB) {
    this.currentColor = rgb;
    if (!this.powered) return; // don't fight the power-off frame with color writes
    this.queueColor(colorCommand(rgb));
  }

  private pushCurrent() {
    this.writeColorNow(this.currentColor);
  }

  // ---- public API ----

  /** Fades from the current color to `target` over `durationMs`. */
  setColor(target: RGB, durationMs = 0) {
    this.stopFade();
    if (durationMs <= 0) {
      this.writeColorNow(target);
      return;
    }
    const from = { ...this.currentColor };
    const start = Date.now();
    this.fadeTimer = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / durationMs);
      // easeInOutCubic — linear RGB ramps read as abrupt at the ends.
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.writeColorNow(lerp(from, target, eased));
      if (t >= 1) this.stopFade();
    }, FADE_FRAME_MS);
  }

  setBrightness(value: number) {
    this.brightness = Math.max(0, Math.min(1, value));
    // Real controller brightness command — the strip dims itself, so the color
    // stays full-saturation and we no longer round-trip RGB through a scale.
    this.queueOneShot(brightnessCommand(this.brightness));
  }

  setPower(on: boolean) {
    this.powered = on;
    this.queueOneShot(powerCommand(on));
    // Re-assert the active color when powering back on, so it doesn't come up
    // on whatever the controller last held.
    if (on) this.writeColorNow(this.currentColor);
  }

  /**
   * Force a controller resync: power off, wait for the strip to reset, then
   * power back on and immediately re-send the selected color. This is the
   * workaround for a battery disconnect / out-of-sync state where the zones end
   * up showing different colors despite sharing the same broadcast channel.
   */
  resyncLights(rgb: RGB) {
    this.stopFade();
    this.currentColor = rgb;
    this.powered = false;
    this.queueOneShot(powerCommand(false));

    setTimeout(() => {
      this.powered = true;
      this.queueOneShot(powerCommand(true));
      this.queueColor(colorCommand(rgb));
    }, 2000);
  }

  private stopFade() {
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }
}

export const ledController = new LedController();
