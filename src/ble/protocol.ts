import { fromByteArray } from 'base64-js';

export const DEVICE_NAME = 'LEDCAR-01-7003';

// ble-plx normalizes to the full 128-bit form on iOS.
export const SERVICE_UUID = '0000ffe0-0000-1000-8000-00805f9b34fb';
export const CHARACTERISTIC_UUID = '0000ffe1-0000-1000-8000-00805f9b34fb';

export type RGB = { r: number; g: number; b: number };

const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
const toHex = (n: number) => clamp(n).toString(16).padStart(2, '0');

/**
 * LED CAR (LEDCAR-01) protocol — recovered by decompiling the OEM "LED LAMP"
 * app (com.home.net.NetConnectBle). Every frame is 9 bytes: starts 0x7b,
 * ends 0xbf. This is NOT the ELK-BLEDOM 0x7e..0xef format — that one only
 * addresses the controller's RGB channel (dash + doors), which is why the
 * original build lit only half the car. These frames drive everything.
 */

// Byte layout, color: 7b {channel} 07 {R} {G} {B} {flag} ff bf
//   channel 0x01 = BROADCAST — drives every zone (dash, doors, footwells,
//                  seats, console). Confirmed on-device: one write does it all.
//                  (0x00 exists but only addresses dash+doors, so we don't use it.)
//   opcode  0x07 = set color
//   flag    0x01 = "hold this color". If a color fails to stick, try 0x00.
const BROADCAST_CHANNEL = 0x01;
const COLOR_HOLD_FLAG = 0x01;

function frame(bytes: number[]): string {
  return bytes.map((b) => toHex(b)).join('');
}

/** Solid color across the whole car — a single broadcast write. */
export function colorCommand({ r, g, b }: RGB): string {
  return frame([0x7b, BROADCAST_CHANNEL, 0x07, r, g, b, COLOR_HOLD_FLAG, 0xff, 0xbf]);
}

/** Master power. */
export function powerCommand(on: boolean): string {
  return frame([0x7b, 0xff, 0x04, on ? 0x01 : 0x00, 0xff, 0xff, 0xff, 0xff, 0xbf]);
}

/**
 * Real hardware brightness (0..1), replacing the old RGB-scaling hack.
 * The OEM app sends two derived bytes: floor(pct*32/100) and pct itself.
 */
export function brightnessCommand(level: number): string {
  const pct = clamp(Math.max(0, Math.min(1, level)) * 100);
  const scaled = Math.floor((pct * 32) / 100);
  return frame([0x7b, 0xff, 0x01, scaled, pct, 0x02, 0xff, 0xff, 0xbf]);
}

/** Built-in effect mode (1-based index, per the OEM mode list). */
export function modeCommand(mode: number): string {
  return frame([0x7b, 0xff, 0x03, clamp(mode), 0xff, 0xff, 0xff, 0xff, 0xbf]);
}

export function hexToBase64(hex: string): string {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  return fromByteArray(bytes);
}

export const OFF: RGB = { r: 0, g: 0, b: 0 };

export function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  return {
    r: parseInt(h.substring(0, 2), 16),
    g: parseInt(h.substring(2, 4), 16),
    b: parseInt(h.substring(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: RGB): string {
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function lerp(a: RGB, b: RGB, t: number): RGB {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  };
}
