import { $, clamp, timeLabel } from "./utilities.js";
import { canvasContext } from "./waveform-renderer.js";

const LEFT = 51;
const BOTTOM = 26;

export function frequencyBounds(rate, lo, hi, scale) {
  const top = rate / 2;
  const minimum = scale === "log" ? 20 : 0;
  const low = clamp(Number(lo) || minimum, minimum, top - 1);
  const high = clamp(Number(hi) || top, low + 1, top);
  return { low, high };
}

export function hzAt(fraction, { low, high }, scale) {
  return scale === "log" ? low * (high / low) ** fraction : low + (high - low) * fraction;
}

export function paintSpectrogram(context, width, height, spec, options) {
  const w = Math.max(0, Math.floor(width - LEFT));
  const h = Math.max(0, Math.floor(height - BOTTOM));
  context.fillStyle = "#151818";
  context.fillRect(0, 0, width, height);
  if (!spec || !w || !h) return;
  const raster = document.createElement("canvas");
  raster.width = w;
  raster.height = h;
  const rasterContext = raster.getContext("2d");
  const image = rasterContext.createImageData(w, h);
  const { values, rows, columns, size, rate } = spec;
  const { scale, range, intensity } = options;
  const ramp = Uint8Array.from({ length: 121 }, (_, i) => Math.round(clamp((i - 120 + intensity) / intensity, 0, 1) * 255));
  for (let y = 0; y < h; y++) {
    const hz = hzAt(1 - (y + .5) / h, range, scale);
    const bin = clamp(Math.round(hz * size / rate), 0, rows - 1);
    for (let x = 0; x < w; x++) {
      const column = Math.min(columns - 1, Math.floor(x / w * columns));
      const level = ramp[values[column * rows + bin]] / 255;
      const offset = (y * w + x) * 4;
      image.data[offset] = 13 + 225 * level ** 2;
      image.data[offset + 1] = 24 + 182 * level;
      image.data[offset + 2] = 29 + 125 * Math.sqrt(level);
      image.data[offset + 3] = 255;
    }
  }
  rasterContext.putImageData(image, 0, 0);
  context.drawImage(raster, LEFT, 0);
  raster.width = raster.height = 0;

  context.fillStyle = "#c0ceca";
  context.font = "11px ui-monospace, monospace";
  context.textAlign = "right";
  for (let i = 0; i <= 4; i++) {
    const label = Math.round(hzAt(1 - i / 4, range, scale));
    const text = label >= 1000 ? (label / 1000).toFixed(1) + "k" : String(label);
    context.fillText(text + " Hz", LEFT - 4, clamp(h * i / 4 + 4, 11, h - 2));
  }
  const ticks = Math.max(2, Math.floor(w / 125));
  for (let i = 0; i <= ticks; i++) {
    context.textAlign = i === 0 ? "left" : i === ticks ? "right" : "center";
    context.fillText(timeLabel(spec.start + (spec.end - spec.start) * i / ticks), LEFT + w * i / ticks - (i === ticks ? 2 : 0), height - 8);
  }
  context.textAlign = "left";
}

export function createSpectrogram(player) {
  const base = $("spectrogram-base");
  const overlay = $("spectrogram-overlay");
  const readout = $("spectrogram-reading");
  const status = $("spectrogram-state");
  const scale = $("frequency-scale");
  const low = $("low-hz");
  const high = $("high-hz");
  const intensity = $("intensity");
  let spec, worker, timer, view, selection, rate;
  let busy = false;
  let dirty = false;
  let revision = 0;
  let position = 0;
  let pendingMeasure, measureCallback;

  function options() {
    return { scale: scale.value, range: frequencyBounds(rate, low.value, high.value, scale.value), intensity: Number(intensity.value) };
  }

  function overlays() {
    const { context, width, height } = canvasContext(overlay);
    context.clearRect(0, 0, width, height);
    if (!spec || width <= LEFT || height <= BOTTOM) return;
    const span = spec.end - spec.start;
    const x = time => LEFT + (time - spec.start) / span * (width - LEFT);
    if (selection) {
      const start = clamp(x(selection.start), LEFT, width);
      const end = clamp(x(selection.end), LEFT, width);
      context.fillStyle = "#d5f5e233";
      context.fillRect(start, 0, end - start, height - BOTTOM);
    }
    if (position >= spec.start && position <= spec.end) {
      context.fillStyle = "#f5deb1";
      context.fillRect(Math.min(width - 1, x(position)), 0, 1, height - BOTTOM);
    }
  }

  function paint() {
    const { context, width, height } = canvasContext(base);
    paintSpectrogram(context, width, height, spec, options());
    overlays();
  }

  function request() {
    if (!worker || busy) return;
    if (pendingMeasure) {
      busy = true;
      worker.postMessage(pendingMeasure);
      pendingMeasure = null;
      return;
    }
    if (!dirty || !view?.end) return;
    dirty = false;
    busy = true;
    const size = Number($("fft-size").value);
    const columns = clamp(Math.ceil((view.end - view.start) * rate * 3 / size), 48, size >= 4096 ? 640 : 900);
    worker.postMessage({ kind: "spectrogram", ...view, size, columns, windowName: $("fft-window").value, revision });
  }

  function schedule() {
    if (!worker) return;
    status.textContent = "Computing spectrogram…";
    revision++;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(request, 110);
  }

  function locate(event) {
    if (!spec) return null;
    const box = overlay.getBoundingClientRect();
    if (event.clientX < box.left + LEFT || event.clientY > box.bottom - BOTTOM) return null;
    const x = clamp((event.clientX - box.left - LEFT) / (box.width - LEFT), 0, 1);
    const y = clamp(1 - (event.clientY - box.top) / (box.height - BOTTOM), 0, 1);
    const settings = options();
    const hz = hzAt(y, settings.range, settings.scale);
    const bin = clamp(Math.round(hz * spec.size / rate), 0, spec.rows - 1);
    const column = Math.min(spec.columns - 1, Math.floor(x * spec.columns));
    const magnitude = spec.values[column * spec.rows + bin] - 120;
    return { time: spec.start + (spec.end - spec.start) * x, hz, magnitude };
  }

  overlay.onpointermove = event => {
    const point = locate(event);
    if (point) readout.value = timeLabel(point.time) + " · " + Math.round(point.hz) + " Hz · " + point.magnitude + " dBFS";
  };
  overlay.onclick = event => {
    const point = locate(event);
    if (point) player.seek(point.time);
  };
  overlay.onpointerleave = () => { readout.value = ""; };
  for (const control of [scale, low, high, intensity]) {
    control.addEventListener(control === intensity ? "input" : "change", () => { paint(); updateLegend(); });
  }
  function updateLegend() {
    if (spec && !busy && !dirty) status.textContent = "Magnitude " + -Number(intensity.value) + " to 0 dBFS · " + spec.columns + " time slices";
  }

  new ResizeObserver(paint).observe(base);
  player.subscribe(value => { position = value.position; overlays(); });
  return {
    setAudio(samples, sampleRate) {
      clearTimeout(timer);
      worker?.terminate();
      worker = null;
      spec = null;
      busy = dirty = false;
      pendingMeasure = null;
      rate = sampleRate;
      low.max = high.max = String(rate ? rate / 2 : 24000);
      readout.value = "";
      status.textContent = samples ? "Preparing sample data…" : "Load audio to generate the spectrogram.";
      paint();
      if (!samples) return;
      const copy = samples.slice();
      worker = new Worker(new URL("./analysis-worker.js", import.meta.url), { type: "module" });
      worker.onerror = () => {
        status.textContent = "The spectrogram could not be computed.";
        worker?.terminate();
        worker = null;
      };
      worker.onmessage = ({ data }) => {
        busy = false;
        if (data.kind === "measure") measureCallback?.(data.value, data.revision);
        else if (data.revision === revision) {
          spec = data.value;
          paint();
          updateLegend();
        }
        if (dirty || pendingMeasure) request();
      };
      worker.postMessage({ kind: "audio", samples: copy, rate }, [copy.buffer]);
      schedule();
    },
    measure(options, callback) {
      if (!worker) return;
      measureCallback = callback;
      pendingMeasure = { kind: "measure", ...options };
      request();
    },
    setView(next) { view = next; schedule(); },
    setSelection(next) { selection = next; overlays(); },
    refresh: schedule,
    snapshot: () => ({ spec, options: options() }),
  };
}
