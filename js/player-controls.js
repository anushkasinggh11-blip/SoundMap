import { $, timeLabel } from "./utilities.js";

export function playerControls(host, player) {
  const root = $("player-controls").content.firstElementChild.cloneNode(true);
  host.replaceChildren(root);
  const seek = root.querySelector('[name="seek"]');
  const volume = root.querySelector('[name="volume"]');
  const speed = root.querySelector('[name="speed"]');
  const seconds = root.querySelector('[name="seconds"]');
  const clock = root.querySelector(".clock");
  const error = root.querySelector(".player-error");
  const fields = [...root.querySelectorAll("input,select,button")];
  let previousDuration;
  const buttons = Object.fromEntries([...root.querySelectorAll("[data-player]")].map(button => [button.dataset.player, button]));

  function play() {
    error.textContent = "";
    return player.play().catch(e => { error.textContent = "Playback could not start. " + e.message; });
  }

  buttons.play.onclick = play;
  buttons.pause.onclick = () => player.pause();
  buttons.stop.onclick = () => player.stop();
  buttons.restart.onclick = () => { player.stop(); play(); };
  seek.oninput = () => player.seek(seek.valueAsNumber);
  volume.oninput = () => player.setVolume(volume.valueAsNumber);
  speed.onchange = () => player.setRate(Number(speed.value));
  root.querySelector("form").onsubmit = event => {
    event.preventDefault();
    player.seek(seconds.valueAsNumber);
  };

  player.subscribe(({ position, duration, playing, rate, volume: level }) => {
    if (previousDuration !== duration) {
      for (const control of fields) control.disabled = !duration;
      seek.max = seconds.max = String(duration);
      previousDuration = duration;
    }
    buttons.play.disabled = !duration || playing;
    buttons.pause.disabled = !playing;
    seek.value = String(position);
    volume.value = String(level);
    speed.value = String(rate);
    clock.value = timeLabel(position) + " / " + timeLabel(duration);
  });

  return {
    shortcut(event) {
      if (event.target.closest("input,select,textarea,button,[contenteditable]") || event.altKey || event.metaKey || event.ctrlKey) return;
      const { position, duration, playing } = player.state();
      if (!duration) return;
      switch (event.code) {
        case "Space": if (playing) player.pause(); else play(); break;
        case "ArrowLeft": player.seek(position - 5); break;
        case "ArrowRight": player.seek(position + 5); break;
        case "Home": player.seek(0); break;
        default: return;
      }
      event.preventDefault();
    },
  };
}
