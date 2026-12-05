export function createFFT(size, windowName = "hann") {
  if (!Number.isInteger(size) || size < 2 || (size & (size - 1))) throw new Error("FFT size must be a power of two.");
  const window = new Float64Array(size);
  const cos = new Float64Array(size / 2);
  const sin = new Float64Array(size / 2);
  const reversed = new Uint32Array(size);
  const real = new Float64Array(size);
  const imaginary = new Float64Array(size);
  const bins = new Float32Array(size / 2);
  let gain = 0;
  for (let i = 0; i < size; i++) {
    window[i] = windowName === "rectangular" ? 1 : .5 - .5 * Math.cos(2 * Math.PI * i / size);
    gain += window[i];
    if (i) reversed[i] = (reversed[i >> 1] >> 1) | (i & 1 ? size >> 1 : 0);
    if (i < size / 2) {
      cos[i] = Math.cos(-2 * Math.PI * i / size);
      sin[i] = Math.sin(-2 * Math.PI * i / size);
    }
  }

  return {
    measure(samples, center) {
      for (let i = 0; i < size; i++) {
        real[reversed[i]] = (samples[center - size / 2 + i] ?? 0) * window[i];
        imaginary[i] = 0;
      }
      for (let width = 2; width <= size; width *= 2) {
        const half = width / 2;
        for (let start = 0; start < size; start += width) {
          for (let i = 0; i < half; i++) {
            const left = start + i;
            const right = left + half;
            const weight = i * (size / width);
            const re = real[right] * cos[weight] - imaginary[right] * sin[weight];
            const im = real[right] * sin[weight] + imaginary[right] * cos[weight];
            real[right] = real[left] - re;
            imaginary[right] = imaginary[left] - im;
            real[left] += re;
            imaginary[left] += im;
          }
        }
      }
      for (let i = 0; i < bins.length; i++) bins[i] = Math.hypot(real[i], imaginary[i]) * (i ? 2 : 1) / gain;
      return bins;
    },
  };
}

export const magnitudeDb = amplitude => Math.max(-120, 20 * Math.log10(Math.max(1e-6, amplitude)));
