import { sampleSeries } from "./audio-buffer-manager.js";
import { audioContext, createPlayer } from "./audio-player.js";
import { audioSlot } from "./audio-slot.js";
import { drawFrequency } from "./frequency-analyzer.js";
import { playerControls } from "./player-controls.js";
import { $, definitionList, timeLabel } from "./utilities.js";
import { canvasContext, createWaveform } from "./waveform-renderer.js";

export function createComparison(playerA) {
  const playerB = createPlayer();
  const players = { A: playerA, B: playerB };
  const waveA = createWaveform($("compare-wave-a"), playerA);
  const waveB = createWaveform($("compare-wave-b"), playerB);
  playerControls($("compare-player-a"), playerA);
  playerControls($("compare-player-b"), playerB);
  const items = { A: null, B: null };
  const plotted = { A: null, B: null };
  const plot = $("compare-frequency");
  const transport = $("compare-status");
  const offset = $("compare-offset");
  const shift = $("seek-both");
  let worker, timer, current;
  let visible = false;
  let running = false;
  let dirty = false;
  let revision = 0;

  function paint() {
    const { context, width, height } = canvasContext(plot);
    const entries = current?.entries ?? [];
    const maximum = Math.max(1, ...entries.map(entry => entry.rate / 2));
    drawFrequency(context, width, height, entries.map(entry => ({
      bins: entry.bins, rate: entry.rate, color: entry.key === "A" ? "#92d6c1" : "#f0c887",
    })), entries.length ? maximum : 24000);
    for (const key of ["A", "B"]) {
      const track = items[key];
      const metrics = entries.find(entry => entry.key === key)?.metrics;
      definitionList($("compare-metrics-" + key.toLowerCase()), track ? [
        ["Duration", timeLabel(track.metadata.duration)], ["Sample rate", track.metadata.sampleRate + " Hz"],
        ["Channels", track.metadata.channels], ["Peak", metrics ? metrics.peak.toFixed(5) : "…"],
        ["RMS", metrics ? metrics.rms.toFixed(5) : "…"],
      ] : []);
    }
    const data = current?.difference;
    const ready = items.A && items.B;
    $("difference-state").textContent = data?.message || (data
      ? data.sourceRatesKnown ? "Compared matching decoded sample grids." : "Compared decoded buffers. At least one source rate is unknown and may have been converted."
      : ready ? "Measuring sample differences…" : "Load both recordings for sample comparison.");
    definitionList($("compare-difference"), data && !data.message ? [
      ["Overlap", timeLabel(data.seconds)], ["Offset used", data.offset.toFixed(6) + " s"],
      ["Changed samples", data.changed + " / " + data.samples],
      ["Peak gap", data.peak.toFixed(7)], ["Mean absolute gap", data.average.toFixed(7)], ["RMS gap", data.rms.toFixed(7)],
    ] : []);
  }

  function request() {
    if (!visible || !worker || running || !dirty) return;
    running = true;
    dirty = false;
    worker.postMessage({ kind: "compare", offset: offset.valueAsNumber || 0, size: Number($("fft-size").value), revision });
  }

  function refresh() {
    revision++;
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(request, 110);
  }

  function postTrack(key) {
    const track = items[key];
    if (!worker) return;
    const channels = track ? Array.from({ length: track.buffer.numberOfChannels }, (_, i) => track.buffer.getChannelData(i).slice()) : [];
    const value = track ? { channels, rate: track.buffer.sampleRate, sourceRate: track.metadata.sourceRate } : null;
    worker.postMessage({ kind: "track", key, track: value }, channels.map(channel => channel.buffer));
  }

  function startWorker() {
    if (worker) return;
    worker = new Worker(new URL("./comparison-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      running = false;
      if (data.revision === revision) { current = data; paint(); }
      request();
    };
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      running = false;
      transport.textContent = "Comparison could not finish.";
    };
    postTrack("A");
    postTrack("B");
  }

  function updateWaves() {
    for (const [key, wave] of [["A", waveA], ["B", waveB]]) {
      const track = items[key];
      if (plotted[key] === track) continue;
      plotted[key] = track;
      wave.setAudio(track ? sampleSeries(track.buffer) : null, track?.buffer.sampleRate);
    }
  }

  function set(key, track) {
    items[key] = track ?? null;
    current = null;
    if (key === "B") playerB.setBuffer(track?.buffer);
    $("compare-a-status").textContent = items.A ? "Recording A · " + items.A.metadata.filename : "Load recording A in Audio Workspace.";
    const ready = Boolean(items.A && items.B);
    for (const id of ["play-both", "pause-both", "stop-both", "seek-both"]) $(id).disabled = !ready;
    $("seek-both-form").querySelector("button").disabled = !ready;
    shift.max = ready ? String(Math.min(items.A.buffer.duration, items.B.buffer.duration)) : "0";
    if (visible) updateWaves();
    postTrack(key);
    refresh();
    paint();
  }

  function both(action) {
    for (const player of Object.values(players)) action(player);
  }
  $("play-both").onclick = async () => {
    try {
      const position = Number(shift.value) || 0;
      if (position < 0 || position >= Math.min(items.A.buffer.duration, items.B.buffer.duration)) {
        transport.textContent = "Choose a shared position before the end of both recordings.";
        return;
      }
      both(player => { player.pause(); player.seek(position); });
      const context = audioContext();
      await context.resume();
      const start = context.currentTime + .06;
      await Promise.all(Object.values(players).map(player => player.play(start)));
      transport.textContent = "Playing from the same position at each player's speed.";
    } catch (error) { transport.textContent = error.message; }
  };
  $("pause-both").onclick = () => both(player => player.pause());
  $("stop-both").onclick = () => both(player => player.stop());
  $("seek-both-form").onsubmit = event => {
    event.preventDefault();
    both(player => player.seek(shift.valueAsNumber));
  };
  offset.oninput = refresh;
  new ResizeObserver(paint).observe(plot);
  audioSlot($("input-b"), track => set("B", track), "B");
  set("A", null);
  return {
    refresh,
    setA(track) { set("A", track); },
    setVisible(next) {
      visible = next;
      if (visible) {
        updateWaves();
        startWorker();
        refresh();
      } else {
        clearTimeout(timer);
        worker?.terminate();
        worker = null;
        running = false;
        playerB.pause();
      }
    },
    snapshot: () => current?.difference ?? null,
  };
}
