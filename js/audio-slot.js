import { loadAudio } from "./audio-loader.js";
import { $, definitionList, fileSize, timeLabel } from "./utilities.js";

export function audioSlot(host, onChange, label = "audio") {
  const shell = $("audio-slot").content.firstElementChild.cloneNode(true);
  host.replaceChildren(shell);
  shell.setAttribute("aria-label", "Recording " + label);
  const input = shell.querySelector("input");
  const issue = shell.querySelector(".issue");
  const remove = shell.querySelector(".remove");
  const metadata = shell.querySelector(".file-meta");
  const preview = shell.querySelector("audio");
  let track;
  let revision = 0;
  let previewUrl;

  function announce(text, error = false) {
    issue.textContent = text;
    issue.classList.toggle("error", error);
  }

  function show(next) {
    if (previewUrl) {
      preview.pause();
      preview.removeAttribute("src");
      preview.load();
      URL.revokeObjectURL(previewUrl);
    }
    previewUrl = null;
    track = next;
    remove.hidden = metadata.hidden = preview.hidden = !track;
    if (track) {
      const m = track.metadata;
      definitionList(metadata, [
        ["File", m.filename], ["Format", m.format], ["File size", fileSize(m.bytes)],
        ["Duration", timeLabel(m.duration)], ["Decoded sample rate", m.sampleRate + " Hz"],
        ["Channels", m.channels], ["Source sample rate", m.sourceRate ? m.sourceRate + " Hz" : "Unknown"],
        ["Source bit depth", m.bitDepth === null ? "Unavailable" : m.bitDepth + " bit"],
      ]);
      previewUrl = URL.createObjectURL(track.file);
      preview.src = previewUrl;
    }
    announce(track ? "" : "Choose a WAV, MP3, Ogg or browser-supported AAC/M4A.");
    onChange(track);
  }

  async function pick(file) {
    const version = ++revision;
    announce("Decoding " + file.name + "…");
    try {
      const next = await loadAudio(file);
      if (version !== revision) return null;
      show(next);
      return next;
    } catch (error) {
      if (version === revision) announce(error.message, true);
      return null;
    }
  }

  input.onchange = () => {
    if (input.files[0]) pick(input.files[0]);
    input.value = "";
  };
  remove.onclick = () => { revision++; show(null); };
  shell.ondragover = event => { event.preventDefault(); shell.classList.add("over"); };
  shell.ondragleave = event => { if (!shell.contains(event.relatedTarget)) shell.classList.remove("over"); };
  shell.ondrop = event => {
    event.preventDefault();
    shell.classList.remove("over");
    if (event.dataTransfer.files.length === 1) pick(event.dataTransfer.files[0]);
    else announce("Drop one audio file at a time.", true);
  };

  return { pick, announce };
}
