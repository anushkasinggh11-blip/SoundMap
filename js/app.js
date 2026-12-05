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
const channel = $("channel");
const windowChoice = $("fft-window");
const spectrogram = createSpectrogram(player);
const frequency = createFrequency(player, () => windowChoice.value, spectrogram.refresh);
const waveform = createWaveform($("waveform-a"), player, spectrogram.setSelection, spectrogram.setView);
let track;

function applyAudio(preserve = false) {
  const samples = track ? sampleSeries(track.buffer, channel.value) : null;
  const rate = track?.buffer.sampleRate;
  spectrogram.setAudio(samples, rate);
  waveform.setAudio(samples, rate, preserve);
  frequency.setAudio(samples, rate);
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
  spectrogram.setSelection(null);
  applyAudio();
}
audioSlot($("input-a"), changeTrack);
changeTrack(null);
channel.onchange = () => applyAudio(true);
windowChoice.onchange = () => { frequency.reset(); spectrogram.refresh(); };
document.addEventListener("keydown", controls.shortcut);
