import { createExports } from "./export-manager.js";
import { createComparison } from "./comparison-view.js";
import { createBookmarks } from "./bookmark-manager.js";
import { createSegments } from "./segment-manager.js";
import { createAnalysisPanel } from "./analysis-panel.js";
import { sampleSeries } from "./audio-buffer-manager.js";
import { createPlayer } from "./audio-player.js";
import { audioSlot } from "./audio-slot.js";
import { createFrequency } from "./frequency-analyzer.js";
import { playerControls } from "./player-controls.js";
import { createSpectrogram } from "./spectrogram-view.js";
import { $ } from "./utilities.js";
import { createWaveform } from "./waveform-renderer.js";

const player = createPlayer();
const controls = playerControls($("player-a"), player);
const comparison = createComparison(player);
const channel = $("channel");
const windowChoice = $("fft-window");
const spectrogram = createSpectrogram(player);
const frequency = createFrequency(player, () => windowChoice.value, spectrogram.refresh);
const waveform = createWaveform($("waveform-a"), player, selectRange, spectrogram.setView);
const segments = createSegments(player, selectRange);
const bookmarks = createBookmarks(player, waveform.setMarkers);
const analysis = createAnalysisPanel(spectrogram.measure, player, waveform, selectRange);
const exports = createExports(exportSnapshot);

function getSettings() {
  const ids = ["channel", "fft-size", "fft-window", "frequency-mode", "frequency-scale", "low-hz", "high-hz",
    "intensity", "silence-threshold", "activity-threshold"];
  return {
    ...Object.fromEntries(ids.map(id => [id, $(id).value])),
    rate: player.state().rate, volume: player.state().volume, view: waveform.snapshots().view,
  };
}

function exportSnapshot() {
  if (!track) return null;
  const { selection, segments: annotations } = segments.snapshot();
  const { stats, regions } = analysis.snapshot();
  return {
    track, wave: waveform.snapshots(), spectrogram: spectrogram.snapshot(),
    report: { metadata: track.metadata, analysisSettings: getSettings(), statistics: stats,
      regions, bookmarks: bookmarks.snapshot(), selection, annotations, comparison: comparison.snapshot() },
  };
}
function selectRange(range) {
  waveform.setSelection(range);
  spectrogram.setSelection(range);
  segments.setSelection(range);
  exports.refresh();
}
let track;

function applyAudio(preserve = false) {
  const samples = track ? sampleSeries(track.buffer, channel.value) : null;
  const rate = track?.buffer.sampleRate;
  spectrogram.setAudio(samples, rate);
  waveform.setAudio(samples, rate, preserve);
  frequency.setAudio(samples, rate);
  analysis.setAudio(track?.metadata);
}
function changeTrack(next) {
  track = next;
  const options = [new Option("Mix", "mix")];
  for (let i = 0; i < (track?.buffer.numberOfChannels ?? 0); i++) {
    options.push(new Option("Channel " + (i + 1), String(i)));
  }
  channel.replaceChildren(...options);
  channel.disabled = !track;
  player.setBuffer(track?.buffer);
  comparison.setA(track);
  segments.setAudio(track?.metadata.duration);
  bookmarks.setAudio(track?.metadata.duration);
  selectRange(null);
  applyAudio();
}
audioSlot($("input-a"), changeTrack);
changeTrack(null);
channel.onchange = () => applyAudio(true);
windowChoice.onchange = () => { frequency.reset(); spectrogram.refresh(); };
$("fft-size").addEventListener("change", comparison.refresh);
document.addEventListener("keydown", controls.shortcut);
function showPage(page) {
  for (const button of document.querySelectorAll("[data-page]")) {
    const active = page === button.dataset.page;
    $(button.dataset.page).hidden = !active;
    button.setAttribute("aria-pressed", String(active));
  }
  comparison.setVisible(page === "compare");
}

for (const button of document.querySelectorAll("[data-page]")) button.onclick = () => showPage(button.dataset.page);
$("show-bookmarks").onclick = () => {
  showPage("workspace");
  $("bookmarks").scrollIntoView({ block: "start" });
};
