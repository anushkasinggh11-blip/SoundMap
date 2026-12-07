import { $, clamp, definitionList } from "./utilities.js";

const LOCATION = "soundmap-defaults";
const defaults = {
  channel: "mix", "fft-size": "2048", "fft-window": "hann", "frequency-mode": "spectrum",
  "frequency-scale": "linear", "low-hz": "0", "high-hz": "0", intensity: "85",
  "silence-threshold": ".015", "activity-threshold": ".18", rate: 1, volume: .55, view: null,
};
export const settingIds = Object.keys(defaults).filter(id => !["rate", "volume", "view"].includes(id));

export function normalizeSettings(input) {
  const values = { ...defaults };
  const choices = {
    "fft-size": ["256", "512", "1024", "2048", "4096", "8192"],
    "fft-window": ["hann", "rectangular"],
    "frequency-scale": ["linear", "log"],
    "frequency-mode": ["spectrum", "bars"],
  };
  for (const [key, options] of Object.entries(choices)) {
    if (options.includes(input?.[key])) values[key] = input[key];
  }
  if (/^(mix|\d{1,2})$/.test(input?.channel)) values.channel = input.channel;
  const limits = { "low-hz": [0, 96000], "high-hz": [0, 96000], intensity: [30, 110], "silence-threshold": [0, .15], "activity-threshold": [.02, .9] };
  for (const [key, [min, max]] of Object.entries(limits)) {
    if (input?.[key] !== undefined && Number.isFinite(Number(input[key]))) values[key] = String(clamp(Number(input[key]), min, max));
  }
  if ([.5, .75, 1, 1.25, 1.5, 2].includes(input?.rate)) values.rate = input.rate;
  if (Number.isFinite(input?.volume)) values.volume = clamp(input.volume, 0, 1);
  if (Number.isFinite(input?.view?.start) && Number.isFinite(input?.view?.end) && input.view.end > input.view.start) values.view = input.view;
  return values;
}

export function createSettings(snapshot, apply) {
  const status = $("settings-state");
  let preferences = { ...defaults };
  function paint() {
    const current = snapshot();
    definitionList($("settings-summary"), [
      ["FFT size", current["fft-size"]], ["Window", current["fft-window"]],
      ["Frequency scale", current["frequency-scale"]], ["Silence threshold", current["silence-threshold"]],
      ["Activity threshold", current["activity-threshold"]], ["Playback speed", current.rate + "×"],
    ]);
  }
  function persist(text) {
    try {
      localStorage.setItem(LOCATION, JSON.stringify(preferences));
      status.textContent = text;
    } catch { status.textContent = "Defaults apply to this tab. Browser storage is unavailable."; }
    paint();
  }
  $("remember-settings").onclick = () => {
    preferences = normalizeSettings({ ...snapshot(), view: null });
    persist("Workspace defaults saved.");
  };
  $("reset-settings").onclick = () => {
    preferences = normalizeSettings();
    apply(preferences);
    persist("Factory defaults restored.");
  };
  return {
    show: paint, normalize: normalizeSettings,
    applyChannel() {
      const channel = $("channel");
      if ([...channel.options].some(option => option.value === preferences.channel)) channel.value = preferences.channel;
    },
    load() {
      try { preferences = normalizeSettings(JSON.parse(localStorage.getItem(LOCATION))); }
      catch { status.textContent = "Using factory defaults."; }
      apply(preferences);
    },
  };
}
