import { createFrequency } from "./frequency-analyzer.js";
import { sampleSeries } from "./audio-buffer-manager.js";
import { createPlayer } from "./audio-player.js";
import { audioSlot } from "./audio-slot.js";
import { playerControls } from "./player-controls.js";
import { $ } from "./utilities.js";
import { createWaveform } from "./waveform-renderer.js";

const player = createPlayer();
const controls = playerControls($("player-a"), player);
const frequency = createFrequency(player);
const waveform = createWaveform($("waveform-a"), player);
function changeTrack(track) {
  player.setBuffer(track?.buffer);
  const samples = track ? sampleSeries(track.buffer) : null;
  waveform.setAudio(samples, track?.buffer.sampleRate);
  frequency.setAudio(samples, track?.buffer.sampleRate);
}
audioSlot($("input-a"), changeTrack);
changeTrack(null);
document.addEventListener("keydown", controls.shortcut);
