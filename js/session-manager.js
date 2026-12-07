import { downloadJson } from "./export-manager.js";
import { eventButton } from "./segment-manager.js";
import { deleteSession, getSession, listSessions, renameSession, saveSession } from "./storage.js";
import { $, el, timeLabel } from "./utilities.js";

async function fingerprint(file) {
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export function createSessions(snapshot, reopen) {
  const form = $("session-form");
  const name = $("session-name");
  const keep = $("session-keep-audio");
  const save = form.querySelector('[type="submit"]');
  const startNew = $("session-new");
  const fileInput = $("session-source");
  const status = $("session-state");
  const list = $("session-list");
  let active, waiting;
  let working = false;
  let generation = 0;

  function detach() {
    active = null;
    waiting = null;
    name.value = "";
    keep.checked = false;
    updateButtons();
  }

  function updateButtons() {
    const available = Boolean(snapshot());
    save.disabled = !available || working;
    save.textContent = active ? "Update session" : "Save session";
    startNew.hidden = !active;
    name.disabled = keep.disabled = !available || working;
  }

  async function load(record, file) {
    if (file.size !== record.report.metadata.bytes || await fingerprint(file) !== record.fingerprint) {
      throw new Error("That file does not match the audio saved with this session.");
    }
    await reopen(record, file);
    active = record;
    name.value = record.name;
    keep.checked = Boolean(record.original);
    updateButtons();
  }

  function chooseOriginal(record) {
    waiting = record;
    status.textContent = "Choose the original audio file for " + record.name + ".";
    fileInput.value = "";
    fileInput.click();
  }

  fileInput.onchange = () => {
    const record = waiting;
    waiting = null;
    const file = fileInput.files[0];
    if (record && file) perform(() => load(record, file), "Session reopened.");
  };

  async function perform(action, message) {
    if (working) return;
    working = true;
    list.inert = true;
    updateButtons();
    status.textContent = "Working…";
    try {
      await action();
      status.textContent = message;
    } catch (error) {
      status.textContent = error.message;
    } finally {
      working = false;
      list.inert = false;
      updateButtons();
    }
  }

  form.onsubmit = event => {
    event.preventDefault();
    const current = snapshot();
    const title = name.value.trim();
    if (!current || !title) return;
    const original = keep.checked ? current.track.file : null;
    const now = Date.now();
    const previous = active;
    perform(async () => {
      const record = {
        id: previous?.id ?? crypto.randomUUID(), name: title, report: current.report,
        position: current.wave.position, createdAt: previous?.createdAt ?? now, updatedAt: now,
        fingerprint: previous?.fingerprint ?? await fingerprint(current.track.file), original,
      };
      await saveSession(record);
      if (snapshot()?.track === current.track) active = record;
      await paint();
    }, "Session saved.");
  };
  startNew.onclick = () => { detach(); name.focus(); };

  async function paint() {
    const requested = ++generation;
    const records = await listSessions();
    if (requested !== generation) return;
    records.sort((a, b) => b.updatedAt - a.updatedAt);
    list.replaceChildren(...records.map(record => {
      const row = el("li");
      const meta = record.report.metadata;
      row.append(el("strong", record.name), el("span", meta.filename + " · " + timeLabel(meta.duration)
        + " · " + (record.original ? "Audio kept locally" : "Original file required"), "hint"),
        eventButton("Reopen", () => {
          if (!record.original) return chooseOriginal(record);
          perform(async () => {
            const fresh = await getSession(record.id);
            if (!fresh?.original) throw new Error("This session is no longer available.");
            const file = fresh.original instanceof File ? fresh.original : new File([fresh.original], meta.filename, { type: fresh.original.type });
            await load(fresh, file);
          }, "Session reopened.");
        }),
        eventButton("Rename", () => {
          const title = prompt("New session name", record.name)?.trim().slice(0, 100);
          if (!title) return;
          perform(async () => {
            if (!await renameSession(record.id, title)) throw new Error("This session is no longer available.");
            if (active?.id === record.id) { active.name = title; name.value = title; }
            await paint();
          }, "Session renamed.");
        }),
        eventButton("Export session", () => {
          const { original, ...metadata } = record;
          downloadJson(metadata, "soundmap-session.json");
          status.textContent = "Session JSON downloaded.";
        }),
        eventButton("Delete session", () => {
          if (!confirm('Delete "' + record.name + '" and any audio stored with it?')) return;
          perform(async () => {
            await deleteSession(record.id);
            if (active?.id === record.id) detach();
            await paint();
          }, "Session deleted.");
        }));
      return row;
    }));
    if (!records.length) list.append(el("li", "No saved sessions yet.", "hint"));
  }

  return {
    detach,
    show() {
      updateButtons();
      if (!working) paint().catch(error => { status.textContent = error.message; });
    },
  };
}
