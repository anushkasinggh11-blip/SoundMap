import { createPlayer } from "./audio-player.js";
import { audioSlot } from "./audio-slot.js";
import { playerControls } from "./player-controls.js";
import { $ } from "./utilities.js";

const player = createPlayer();
const controls = playerControls($("player-a"), player);
audioSlot($("input-a"), track => player.setBuffer(track?.buffer));
document.addEventListener("keydown", controls.shortcut);
