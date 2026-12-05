import { createFFT, magnitudeDb } from "./fft.js";

export function makeSpectrogram(samples, rate, start, end, size, windowName, columns) {
  const fft = createFFT(size, windowName);
  const rows = size / 2;
  const values = new Uint8Array(columns * rows);
  for (let column = 0; column < columns; column++) {
    const center = Math.round((start + (end - start) * (column + .5) / columns) * rate);
    const bins = fft.measure(samples, center);
    for (let bin = 0; bin < rows; bin++) {
      values[column * rows + bin] = Math.round(magnitudeDb(bins[bin]) + 120);
    }
  }
  return { values, columns, rows, start, end, size, rate };
}
