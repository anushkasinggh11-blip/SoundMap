import { createFFT, magnitudeDb } from "./fft.js";

export function channelMetrics(channels) {
  let peak = 0;
  let energy = 0;
  let count = 0;
  for (const samples of channels) {
    for (const sample of samples) {
      peak = Math.max(peak, Math.abs(sample));
      energy += sample * sample;
    }
    count += samples.length;
  }
  return { peak, rms: Math.sqrt(energy / count) };
}

export function frequencyProfile(channels, size) {
  const fft = createFFT(size);
  const summedPower = new Float64Array(size / 2);
  const count = Math.min(32, Math.max(1, Math.ceil(channels[0].length / size)));
  for (const samples of channels) {
    for (let step = 0; step < count; step++) {
      const center = Math.floor((step + .5) / count * samples.length);
      const measured = fft.measure(samples, center);
      for (let i = 0; i < measured.length; i++) summedPower[i] += measured[i] ** 2;
    }
  }
  return Float32Array.from(summedPower, power => magnitudeDb(Math.sqrt(power / (count * channels.length))));
}

export function compareSamples(a, b, offset = 0) {
  if (!a || !b) return { message: "Load recordings A and B to compare their samples." };
  if (a.rate !== b.rate || a.channels.length !== b.channels.length) {
    return { message: "Sample differences require matching decoded sample rates and channel counts." };
  }
  const shift = Math.round(offset * a.rate);
  const startA = Math.max(0, -shift);
  const startB = Math.max(0, shift);
  const frames = Math.min(a.channels[0].length - startA, b.channels[0].length - startB);
  if (frames <= 0) return { message: "The recordings do not overlap at this offset." };
  let peak = 0;
  let absolute = 0;
  let energy = 0;
  let changed = 0;
  for (let channel = 0; channel < a.channels.length; channel++) {
    const x = a.channels[channel];
    const y = b.channels[channel];
    for (let i = 0; i < frames; i++) {
      const gap = Math.abs(x[startA + i] - y[startB + i]);
      if (gap !== 0) changed++;
      peak = Math.max(peak, gap);
      absolute += gap;
      energy += gap * gap;
    }
  }
  const samples = frames * a.channels.length;
  return {
    frames, samples, seconds: frames / a.rate, changed,
    peak, average: absolute / samples, rms: Math.sqrt(energy / samples),
    offset: shift / a.rate, sourceRatesKnown: Boolean(a.sourceRate && b.sourceRate),
  };
}
