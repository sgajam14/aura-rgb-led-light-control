/**
 * Iterative in-place radix-2 Cooley-Tukey FFT.
 *
 * Every FFT library on npm either pulls in a Node polyfill chain or is heavier
 * than the ~60 lines it takes to do this. We only ever need power-of-two real
 * input, so this is the whole requirement.
 */

const cache = new Map<number, { cos: Float32Array; sin: Float32Array; rev: Uint32Array }>();

function tables(n: number) {
  const hit = cache.get(n);
  if (hit) return hit;

  const cos = new Float32Array(n / 2);
  const sin = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((-2 * Math.PI * i) / n);
    sin[i] = Math.sin((-2 * Math.PI * i) / n);
  }

  const bits = Math.log2(n);
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }

  const t = { cos, sin, rev };
  cache.set(n, t);
  return t;
}

/** Hann window, applied in place. Reduces spectral leakage from frame edges. */
export function hann(samples: Float32Array): Float32Array {
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    samples[i] *= 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
  }
  return samples;
}

/**
 * Returns the magnitude spectrum (length n/2) of a real signal.
 * `input.length` must be a power of two.
 */
export function magnitudeSpectrum(input: Float32Array): Float32Array {
  const n = input.length;
  const { cos, sin, rev } = tables(n);

  const re = new Float32Array(n);
  const im = new Float32Array(n);
  for (let i = 0; i < n; i++) re[i] = input[rev[i]];

  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = i, k = 0; j < i + half; j++, k += step) {
        const l = j + half;
        const tre = re[l] * cos[k] - im[l] * sin[k];
        const tim = re[l] * sin[k] + im[l] * cos[k];
        re[l] = re[j] - tre;
        im[l] = im[j] - tim;
        re[j] += tre;
        im[j] += tim;
      }
    }
  }

  const mag = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
  return mag;
}
