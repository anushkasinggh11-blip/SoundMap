import { $, el, timeLabel } from "./utilities.js";

export function eventButton(text, click) {
  const button = el("button", text);
  button.type = "button";
  button.onclick = click;
  return button;
}

export function createSegments(player, onSelection) {
  const rangeForm = $("range-form");
  const saveForm = $("save-range");
  const start = $("range-start");
  const end = $("range-end");
  const preview = $("preview-range");
  const loop = $("loop-range");
  const clear = $("clear-range");
  const title = $("segment-title");
  const note = $("segment-note");
  const cancel = $("cancel-segment");
  const status = $("range-state");
  const list = $("saved-ranges");
  let duration = 0;
  let selection;
  let items = [];
  let editing;
  let wasLooping = false;

  function controls() {
    for (const field of rangeForm.elements) field.disabled = !duration;
    for (const field of saveForm.elements) field.disabled = !selection;
    preview.disabled = loop.disabled = clear.disabled = !selection;
    cancel.hidden = !editing;
    saveForm.querySelector('[type="submit"]').textContent = editing ? "Update segment" : "Save segment";
  }

  function setSelection(range) {
    selection = range && range.end > range.start ? { start: range.start, end: range.end } : null;
    start.value = selection ? String(Number(selection.start.toFixed(6))) : "";
    end.value = selection ? String(Number(selection.end.toFixed(6))) : "";
    status.value = selection ? "Length " + timeLabel(selection.end - selection.start) : "No selection";
    controls();
  }

  function resetEdit() {
    editing = null;
    title.value = note.value = "";
    controls();
  }

  function paint() {
    list.replaceChildren(...items.map(item => {
      const row = el("li");
      row.append(
        eventButton(item.title + " · " + timeLabel(item.start) + " → " + timeLabel(item.end), () => {
          onSelection(item);
          player.seek(item.start);
        }),
        el("span", item.note, "hint"),
        eventButton("Edit segment", () => {
          editing = item.id;
          title.value = item.title;
          note.value = item.note;
          onSelection(item);
          title.focus();
        }),
        eventButton("Delete segment", () => {
          if (!confirm("Delete this saved segment?")) return;
          items = items.filter(saved => saved !== item);
          if (editing === item.id) resetEdit();
          paint();
        }),
      );
      return row;
    }));
  }

  rangeForm.onsubmit = event => {
    event.preventDefault();
    const from = start.valueAsNumber;
    const to = end.valueAsNumber;
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to > duration || to <= from) {
      status.value = "Enter a start and end within the audio, with end after start.";
    } else onSelection({ start: from, end: to });
  };

  function play(isLoop) {
    if (!selection) return;
    player.playRange(selection, isLoop).catch(error => { status.value = error.message; });
  }

  player.subscribe(({ looping }) => {
    if (looping && selection) status.value = "Looping selection. Use Stop to exit the loop.";
    else if (wasLooping && selection) status.value = "Length " + timeLabel(selection.end - selection.start);
    wasLooping = looping;
  });

  preview.onclick = () => play(false);
  loop.onclick = () => play(true);
  clear.onclick = () => { player.clearRange(); onSelection(null); resetEdit(); };
  cancel.onclick = resetEdit;
  saveForm.onsubmit = event => {
    event.preventDefault();
    if (!selection || !title.value.trim()) { status.value = "Select audio and enter a title."; return; }
    const old = items.find(item => item.id === editing);
    const item = { ...selection, id: old?.id ?? crypto.randomUUID(), title: title.value.trim(), note: note.value.trim(), date: old?.date ?? Date.now() };
    items = items.filter(saved => saved.id !== item.id).concat(item).sort((a, b) => a.start - b.start);
    resetEdit();
    paint();
    status.value = "Segment saved.";
  };

  return {
    setSelection,
    setAudio(seconds, saved = []) {
      duration = seconds ?? 0;
      start.max = end.max = String(duration);
      items = saved;
      resetEdit();
      setSelection(null);
      paint();
    },
    snapshot: () => ({ selection, segments: items }),
  };
}
