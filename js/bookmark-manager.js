import { eventButton } from "./segment-manager.js";
import { $, el, timeLabel } from "./utilities.js";

export function createBookmarks(player, setMarkers) {
  const form = $("bookmark-form");
  const time = $("bookmark-time");
  const title = $("bookmark-title");
  const category = $("bookmark-category");
  const note = $("bookmark-note");
  const save = $("save-bookmark");
  const cancel = $("cancel-bookmark");
  const status = $("bookmark-state");
  const list = $("bookmark-list");
  let duration = 0;
  let items = [];
  let editing;

  function reset() {
    form.reset();
    time.value = String(Number(player.state().position.toFixed(6)));
    editing = null;
    save.textContent = "Add bookmark";
    cancel.hidden = true;
  }

  function paint() {
    setMarkers(items);
    for (const field of form.elements) field.disabled = !duration;
    list.replaceChildren(...items.map(item => {
      const row = el("li");
      row.append(
        eventButton(timeLabel(item.time) + " · " + item.title, () => player.seek(item.time)),
        el("span", item.category + (item.note ? " · " + item.note : ""), "hint"),
        eventButton("Edit bookmark", () => {
          editing = item.id;
          time.value = String(item.time);
          title.value = item.title;
          category.value = item.category;
          note.value = item.note;
          cancel.hidden = false;
          save.textContent = "Update bookmark";
          title.focus();
        }),
        eventButton("Delete bookmark", () => {
          if (!confirm("Delete this bookmark?")) return;
          items = items.filter(bookmark => bookmark !== item);
          if (editing === item.id) reset();
          paint();
        }),
      );
      return row;
    }));
  }

  $("bookmark-now").onclick = () => { time.value = String(Number(player.state().position.toFixed(6))); };
  cancel.onclick = reset;
  form.onsubmit = event => {
    event.preventDefault();
    const at = time.valueAsNumber;
    if (!duration || !Number.isFinite(at) || at < 0 || at > duration || !title.value.trim()) {
      status.textContent = "Enter a title and a timestamp within the recording.";
      return;
    }
    const old = items.find(item => item.id === editing);
    const item = { id: old?.id ?? crypto.randomUUID(), time: at, title: title.value.trim(), category: category.value,
      note: note.value.trim(), date: old?.date ?? Date.now() };
    items = items.filter(bookmark => bookmark.id !== item.id).concat(item).sort((a, b) => a.time - b.time);
    reset();
    paint();
    status.textContent = "Bookmark saved.";
  };

  return {
    setAudio(seconds, saved = []) {
      duration = seconds ?? 0;
      time.max = String(duration);
      items = saved;
      reset();
      paint();
      status.textContent = duration ? "Use a marker or bookmark row to seek." : "Load a recording to add bookmarks.";
    },
    snapshot: () => items,
  };
}
