import { $, clamp, timeLabel } from "./utilities.js";

export const AXIS = 25;
const BLOCK = 256;

export function makePeaks(samples) {
  const low = new Float32Array(Math.ceil(samples.length / BLOCK));
  const high = new Float32Array(low.length);
  low.fill(Infinity);
  high.fill(-Infinity);
  for (let i = 0; i < samples.length; i++) {
    const block = Math.floor(i / BLOCK);
    if (samples[i] < low[block]) low[block] = samples[i];
    if (samples[i] > high[block]) high[block] = samples[i];
  }
  return { low, high, samples };
}

export function peaksBetween(peaks, first, last) {
  const { low, high, samples } = peaks;
  let min = Infinity;
  let max = -Infinity;
  let index = Math.min(first, samples.length - 1);
  const end = Math.max(index + 1, last);
  while (index < end) {
    if (index % BLOCK === 0 && index + BLOCK <= end) {
      const block = index / BLOCK;
      min = Math.min(min, low[block]);
      max = Math.max(max, high[block]);
      index += BLOCK;
    } else {
      min = Math.min(min, samples[index]);
      max = Math.max(max, samples[index++]);
    }
  }
  return [min, max];
}

export function canvasContext(canvas) {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(width * ratio));
  const h = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { context, width, height };
}

export function paintWave(context, width, height, peaks, rate, view) {
  const plot = height - AXIS;
  context.fillStyle = "#151818";
  context.fillRect(0, 0, width, height);
  if (width < 1 || plot < 1) return;
  context.strokeStyle = "#394642";
  context.beginPath();
  for (const fraction of [.12, .5, .88]) {
    context.moveTo(0, plot * fraction);
    context.lineTo(width, plot * fraction);
  }
  context.moveTo(0, plot);
  context.lineTo(width, plot);
  context.stroke();
  if (!peaks) {
    context.fillStyle = "#adbab6";
    context.fillText("Load audio to see its waveform.", 12, plot / 2 - 10);
    return;
  }

  context.strokeStyle = "#92d6c1";
  const middle = plot / 2;
  const span = (view.end - view.start) * rate;
  context.beginPath();
  for (let x = 0; x < width; x++) {
    const first = Math.floor(view.start * rate + span * x / width);
    const last = Math.min(peaks.samples.length, Math.ceil(view.start * rate + span * (x + 1) / width));
    const [low, high] = peaksBetween(peaks, first, last);
    const top = middle - clamp(high, -1, 1) * plot * .38;
    const bottom = middle - clamp(low, -1, 1) * plot * .38;
    context.moveTo(x + .5, top);
    context.lineTo(x + .5, Math.max(top + 1, bottom));
  }
  context.stroke();

  context.font = "11px ui-monospace, monospace";
  context.fillStyle = "#c0ceca";
  const ticks = Math.max(2, Math.floor(width / 125));
  for (let i = 0; i <= ticks; i++) {
    const x = width * i / ticks;
    context.textAlign = i === 0 ? "left" : i === ticks ? "right" : "center";
    context.fillText(timeLabel(view.start + (view.end - view.start) * i / ticks), x + (i === 0 ? 3 : i === ticks ? -3 : 0), height - 8);
  }
  context.textAlign = "left";
  for (const [label, fraction] of [[" +1", .12], [" 0", .5], [" −1", .88]]) context.fillText(label, 3, plot * fraction - 4);
}

export function createWaveform(host, player, onSelection = () => {}, onView = () => {}) {
  const shell = $("waveform-controls").content.firstElementChild.cloneNode(true);
  host.replaceChildren(shell);
  const base = shell.querySelector(".wave-base");
  const overlay = shell.querySelector(".wave-overlay");
  const output = shell.querySelector(".selection");
  const buttons = shell.querySelectorAll("[data-wave]");
  let peaks, sampleRate, duration = 0;
  let view = { start: 0, end: 0 };
  let selection;
  let position = 0;
  let gesture;
  let regions = [];
  let markers = [];

  function overlays() {
    const { context, width, height } = canvasContext(overlay);
    const plot = height - AXIS;
    context.clearRect(0, 0, width, height);
    if (!duration || width < 1 || plot < 1) return;
    const x = time => (time - view.start) / (view.end - view.start) * width;
    const colors = { silent: "#384d675d", low: "#45484c60", high: "#328f7859", transient: "#ac724e69" };
    for (const region of regions) {
      const start = clamp(x(region.start), 0, width);
      const end = clamp(x(region.end), 0, width);
      if (end <= start) continue;
      context.fillStyle = colors[region.type];
      context.fillRect(start, plot - 7, Math.max(1, end - start), 7);
    }
    if (selection) {
      const start = clamp(x(selection.start), 0, width);
      const end = clamp(x(selection.end), 0, width);
      context.fillStyle = "#8ed4c14a";
      context.fillRect(start, 0, end - start, plot);
      context.fillStyle = "#aef6dd";
      if (start > 0 && start < width) context.fillRect(start, 0, 2, plot);
      if (end > 0 && end < width) context.fillRect(end - 2, 0, 2, plot);
    }
    context.fillStyle = "#e7bc70";
    for (const marker of markers) {
      const mark = x(marker.time);
      if (mark < 0 || mark > width) continue;
      context.fillRect(mark, 0, 1, plot);
      context.beginPath();
      context.moveTo(mark - 5, 0);
      context.lineTo(mark + 5, 0);
      context.lineTo(mark, 10);
      context.fill();
    }
    const playhead = x(position);
    if (playhead >= 0 && playhead <= width) {
      context.fillStyle = "#f5deb1";
      context.fillRect(Math.min(width - 1, playhead), 0, 1, plot);
    }
  }

  function redraw() {
    const { context, width, height } = canvasContext(base);
    paintWave(context, width, height, peaks, sampleRate, view);
    overlays();
  }

  function setView(start, span) {
    if (!duration) return;
    span = clamp(span, Math.min(.025, duration), duration);
    const begin = clamp(start, 0, duration - span);
    view = { start: begin, end: begin + span };
    redraw();
    onView(view);
  }

  function setSelection(range) {
    selection = range;
    output.value = range ? timeLabel(range.start) + " → " + timeLabel(range.end) + " (" + timeLabel(range.end - range.start) + ")" : "No selection";
    overlays();
  }

  function timeAt(clientX) {
    const box = overlay.getBoundingClientRect();
    return view.start + clamp((clientX - box.left) / box.width, 0, 1) * (view.end - view.start);
  }

  overlay.onpointerdown = event => {
    if (event.button !== 0 || !duration || gesture) return;
    const time = timeAt(event.clientX);
    const box = overlay.getBoundingClientRect();
    const tolerance = (view.end - view.start) * 9 / box.width;
    let edge;
    if (!event.shiftKey && selection) {
      if (Math.abs(time - selection.start) <= tolerance) edge = "start";
      else if (Math.abs(time - selection.end) <= tolerance) edge = "end";
    }
    gesture = { x: event.clientX, time, view, edge, pan: event.shiftKey, before: selection, moved: false };
    overlay.setPointerCapture(event.pointerId);
  };
  overlay.onpointermove = event => {
    if (!gesture || !overlay.hasPointerCapture(event.pointerId)) return;
    const distance = event.clientX - gesture.x;
    if (Math.abs(distance) < 4 && !gesture.moved) return;
    gesture.moved = true;
    const span = gesture.view.end - gesture.view.start;
    if (gesture.pan) {
      setView(gesture.view.start - distance / overlay.getBoundingClientRect().width * span, span);
    } else {
      const current = timeAt(event.clientX);
      const anchor = gesture.edge ? gesture.before[gesture.edge === "start" ? "end" : "start"] : gesture.time;
      setSelection({ start: Math.min(anchor, current), end: Math.max(anchor, current) });
    }
  };
  overlay.onpointerup = event => {
    if (!gesture || !overlay.hasPointerCapture(event.pointerId)) return;
    if (!gesture.moved) {
      const clicked = timeAt(event.clientX);
      const box = overlay.getBoundingClientRect();
      const tolerance = (view.end - view.start) * 8 / box.width;
      const marker = event.clientY - box.top < 14 && markers.find(mark => Math.abs(mark.time - clicked) <= tolerance);
      const isActivityBand = event.clientY - box.top >= box.height - AXIS - 7 && event.clientY - box.top < box.height - AXIS;
      const region = isActivityBand && regions.find(item => clicked >= item.start && clicked < item.end);
      if (region) {
        setSelection(region);
        onSelection(region);
      }
      player.seek(marker ? marker.time : region ? region.start : clicked);
    }
    else if (!gesture.pan) onSelection(selection);
    gesture = null;
  };
  overlay.onlostpointercapture = () => {
    if (gesture && !gesture.pan) setSelection(gesture.before);
    gesture = null;
  };
  for (const button of buttons) {
    button.onclick = () => {
      const span = view.end - view.start;
      const center = position >= view.start && position <= view.end ? position : (view.start + view.end) / 2;
      switch (button.dataset.wave) {
        case "fit": setView(0, duration); break;
        case "in": setView(center - span / 4, span / 2); break;
        case "out": setView(center - span, span * 2); break;
        case "left": setView(view.start - span / 3, span); break;
        case "right": setView(view.start + span / 3, span); break;
      }
    };
  }

  new ResizeObserver(redraw).observe(base);
  player.subscribe(value => { position = value.position; overlays(); });
  return {
    setAudio(samples, rate, preserve = false) {
      peaks = samples ? makePeaks(samples) : null;
      sampleRate = rate;
      duration = samples ? samples.length / rate : 0;
      if (!preserve) view = { start: 0, end: duration };
      for (const button of buttons) button.disabled = !duration;
      if (!preserve) setSelection(null);
      redraw();
      onView(view);
    },
    setSelection,
    setMarkers(next) { markers = next; overlays(); },
    setRegions(next) { regions = next; overlays(); },
    setView,
    snapshots: () => ({ peaks, sampleRate, view, selection, position }),
  };
}
