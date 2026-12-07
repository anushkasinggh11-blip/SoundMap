import assert from "node:assert/strict";
import test from "node:test";
import { identifyAudio } from "../js/audio-loader.js";
import { scanAudio, silenceShare } from "../js/audio-statistics.js";
import { channelMetrics, compareSamples, frequencyProfile } from "../js/comparison-engine.js";
import { annotationReport } from "../js/export-manager.js";
import { createFFT } from "../js/fft.js";
import { detectRegions } from "../js/region-detector.js";
import { normalizeSettings } from "../js/settings-manager.js";
import { makeSpectrogram } from "../js/spectrogram-engine.js";
import { frequencyBounds, hzAt } from "../js/spectrogram-view.js";
import { encodeWav } from "../js/wav-encoder.js";
import { makePeaks, peaksBetween } from "../js/waveform-renderer.js";

const peakBin = bins => bins.reduce((best, value, index) => value > bins[best] ? index : best, 0);

test("WAV export writes valid PCM metadata and preserves interleaved channel order", () => {
  const channels = [Float32Array.of(.1, -1, .5, .2), Float32Array.of(.3, 1, -.5, .1)];
  const buffer = { sampleRate: 8000, numberOfChannels: 2, length: 4, getChannelData: i => channels[i] };
  const bytes = encodeWav(buffer, { start: 1 / 8000, end: 3 / 8000 });
  const view = new DataView(bytes);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(40, true), 8);
  assert.deepEqual([44, 46, 48, 50].map(offset => view.getInt16(offset, true)), [-32768, 32767, 16384, -16384]);
  assert.deepEqual(identifyAudio(new Uint8Array(bytes), bytes.byteLength), { format: "WAV", rate: 8000, bits: 16 });
  assert.throws(() => identifyAudio(new Uint8Array(bytes), 46), /truncated/);
  assert.throws(() => identifyAudio(Uint8Array.of(5, 6, 7), 3), /Choose/);
});

test("min/max aggregation keeps impulse samples on block boundaries", () => {
  const samples = new Float32Array(800);
  samples[256] = -.65;
  samples[650] = .8;
  const peaks = makePeaks(samples);
  assert.deepEqual(peaksBetween(peaks, 240, 620), [samples[256], 0]);
  assert.deepEqual(peaksBetween(peaks, 648, 660), [0, samples[650]]);
  assert.deepEqual(peaksBetween(peaks, 0, samples.length), [samples[256], samples[650]]);
});

test("FFT resolves a known tone with the Hann and rectangular windows", () => {
  const size = 256;
  const samples = Float32Array.from({ length: 512 }, (_, index) => .5 * Math.sin(2 * Math.PI * 18 * index / size));
  for (const window of ["hann", "rectangular"]) {
    const values = createFFT(size, window).measure(samples, 256);
    assert.equal(peakBin(values), 18);
    assert.ok(Math.abs(values[18] - .5) < .00001);
  }
  assert.equal(peakBin(frequencyProfile([samples], size)), 18);
});

test("spectrogram time slices distinguish two real pitches", () => {
  const size = 256;
  const samples = Float32Array.from({ length: 1024 }, (_, i) => Math.sin(2 * Math.PI * (i < 512 ? 12 : 23) * i / size));
  const spec = makeSpectrogram(samples, 8192, 0, .125, size, "hann", 4);
  assert.equal(spec.rows, 128);
  assert.equal(peakBin(spec.values.subarray(0, 128)), 12);
  assert.equal(peakBin(spec.values.subarray(128 * 3)), 23);
  assert.equal(hzAt(.5, {low: 20, high: 2000}, "log"), 200);
  assert.deepEqual(frequencyBounds(8000, 0, 0, "linear"), { low: 0, high: 4000 });
});

test("silence threshold, clipping and region counts use sample values", () => {
  const samples = Float32Array.from({ length: 200 }, (_, i) => i < 50 ? 0 : i < 100 ? .01 : i < 150 ? .8 : 1);
  const audio = scanAudio(samples, 500);
  assert.equal(audio.peak, 1);
  assert.equal(audio.clipping, 50);
  assert.equal(silenceShare(audio.histogram, .005), 25);
  assert.equal(silenceShare(audio.histogram, .02), 50);
  const types = detectRegions(audio.envelope, .005, .2).map(region => region.type);
  assert.deepEqual(types, ["silent", "low", "transient", "high"]);
  assert.ok(Math.abs(channelMetrics([samples]).rms - audio.rms) < 1e-9);
});

test("aligned difference uses overlap and refuses incompatible sample grids", () => {
  const a = { rate: 8000, sourceRate: 8000, channels: [Float32Array.of(0, .5, 1, .25)] };
  const b = { ...a, channels: [Float32Array.of(-.5, 0, .5, 1)] };
  assert.equal(compareSamples(a, a).rms, 0);
  const aligned = compareSamples(a, b, 1 / 8000);
  assert.equal(aligned.changed, 0);
  assert.equal(aligned.frames, 3);
  assert.match(compareSamples(a, { ...a, rate: 16000 }).message, /matching/);
  assert.match(compareSamples(a, { ...a, channels: [a.channels[0], a.channels[0]] }).message, /matching/);
  assert.match(compareSamples(a, b, 3).message, /do not overlap/);
});

test("annotation downloads escape markup and preferences preserve accepted values", () => {
  const filename = '<img src=x onerror="alert(1)">';
  const report = annotationReport({ metadata: { filename, duration: 1, sampleRate: 8000, channels: 1 },
    analysisSettings: {}, statistics: null, bookmarks: [], annotations: [], selection: null });
  assert.ok(report.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"));
  assert.ok(!report.includes(filename));
  const settings = normalizeSettings({ "fft-size": "123", intensity: "200", "frequency-scale": "log", rate: .75 });
  assert.equal(settings["fft-size"], "2048");
  assert.equal(settings.intensity, "110");
  assert.equal(settings["frequency-scale"], "log");
  assert.equal(settings.rate, .75);
});
