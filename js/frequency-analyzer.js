import { createFFT, magnitudeDb } from "./fft.js";
import { $, clamp } from "./utilities.js";
import { canvasContext } from "./waveform-renderer.js";

export function drawFrequency(context, width, height, series, maxHz, bars = false) {
  context.fillStyle = "#151818";
  context.fillRect(0, 0, width, height);
  const left = 43;
  const bottom = height - 22;
  const span = width - left - 6;
  const y = db => 7 + (0 - clamp(db, -100, 0)) / 100 * (bottom - 7);
  if (span < 1 || bottom < 8) return;
  context.font = "11px ui-monospace, monospace";
  context.textAlign = "left";
  for (const level of [0, -25, -50, -75, -100]) {
    const line = y(level);
    context.fillStyle = "#b0bcb9";
    context.fillText(level + " dB", 2, line + 4);
    context.fillStyle = "#34403e";
    context.fillRect(left, line, span, 1);
  }
  context.fillStyle = "#b0bcb9";
  const ticks = Math.max(2, Math.floor(span / 110));
  for (let i = 0; i <= ticks; i++) {
    const label = Math.round(maxHz * i / ticks) + " Hz";
    context.textAlign = i === 0 ? "left" : i === ticks ? "right" : "center";
    context.fillText(label, left + span * i / ticks, height - 5);
  }
  if (!series.length) {
    context.textAlign = "left";
    context.fillText("Load a recording for the spectrum.", left + 9, 27);
  }
  for (const { bins, rate, color } of series) {
    if (!bins.length) continue;
    const count = Math.min(bins.length, Math.ceil(span / (bars ? 10 : 1)));
    context.strokeStyle = context.fillStyle = color;
    context.beginPath();
    for (let i = 0; i < count; i++) {
      const from = Math.floor(i / count * bins.length);
      const to = Math.max(from + 1, Math.floor((i + 1) / count * bins.length));
      let max = -100;
      for (let bin = from; bin < to; bin++) max = Math.max(max, bins[bin]);
      const x = left + i / count * span * (rate / 2 / maxHz);
      if (bars) context.fillRect(x, y(max), Math.max(1, span / count - 2), bottom - y(max));
      else if (i) context.lineTo(x, y(max));
      else context.moveTo(x, y(max));
    }
    if (!bars) context.stroke();
  }
}

export function createFrequency(player, getWindow = () => "hann", onFFT = () => {}) {
  const canvas = $("frequency-plot");
  const fftSize = $("fft-size");
  const mode = $("frequency-mode");
  const reading = $("frequency-reading");
  let samples, sampleRate, fft, values;
  let liveRate = 0;
  let lastPosition;
  let lastPlaying;
  let lastPaint = 0;

  function compute(force = false) {
    const state = player.state();
    if (!samples) { paint(); return; }
    if (!force && state.playing && performance.now() - lastPaint < 45) return;
    if (!force && !state.playing && lastPlaying === false && state.position === lastPosition) return;
    lastPosition = state.position;
    lastPlaying = state.playing;
    lastPaint = performance.now();
    if (mode.value === "bars") {
      if (state.playing) {
        const analyser = player.analyser();
        analyser.fftSize = Number(fftSize.value);
        analyser.getFloatFrequencyData(values);
        liveRate = analyser.context.sampleRate;
      } else values.fill(-120);
    } else {
      const measured = fft.measure(samples, Math.round(state.position * sampleRate));
      for (let i = 0; i < values.length; i++) values[i] = magnitudeDb(measured[i]);
    }
    paint();
  }

  function paint() {
    const { context, width, height } = canvasContext(canvas);
    const hz = mode.value === "bars" && liveRate ? liveRate : sampleRate ?? 48000;
    const series = samples ? [{ bins: values, rate: hz, color: "#92d6c1" }] : [];
    drawFrequency(context, width, height, series, hz / 2, mode.value === "bars");
    if (!samples) reading.value = "";
    else if (mode.value === "bars" && !player.state().playing) reading.value = "Play audio to see live bars.";
    else reading.value = "Bin width " + (hz / Number(fftSize.value)).toFixed(2) + " Hz";
  }

  function reset() {
    fft = createFFT(Number(fftSize.value), getWindow());
    values = new Float32Array(Number(fftSize.value) / 2);
    compute(true);
  }

  fftSize.onchange = () => { reset(); onFFT(); };
  mode.onchange = () => compute(true);
  canvas.onpointermove = event => {
    if (!samples || mode.value === "bars" && !player.state().playing) return;
    const box = canvas.getBoundingClientRect();
    const rate = mode.value === "bars" && liveRate ? liveRate : sampleRate;
    const i = clamp(Math.floor((event.clientX - box.left - 43) / Math.max(1, box.width - 49) * values.length), 0, values.length - 1);
    const db = Number.isFinite(values[i]) ? values[i].toFixed(1) + " dB" : "below display range";
    reading.value = (i * rate / Number(fftSize.value)).toFixed(1) + " Hz · " + db;
  };
  new ResizeObserver(paint).observe(canvas);
  player.subscribe(() => compute());

  return { setAudio(next, rate) { samples = next; sampleRate = rate; liveRate = 0; reset(); }, reset };
}
