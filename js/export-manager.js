import { paintSpectrogram } from "./spectrogram-view.js";
import { $, timeLabel } from "./utilities.js";
import { encodeWav } from "./wav-encoder.js";
import { paintWave } from "./waveform-renderer.js";

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function downloadJson(data, name) {
  download(new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" }), name);
}

function escape(value) {
  return String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function annotationReport(report) {
  const meta = report.metadata;
  const settings = Object.entries(report.analysisSettings).map(([key, value]) =>
    "<dt>" + escape(key) + "</dt><dd>" + escape(typeof value === "object" ? JSON.stringify(value) : value) + "</dd>").join("");
  const stats = Object.entries(report.statistics ?? {}).map(([key, value]) =>
    "<dt>" + escape(key) + "</dt><dd>" + escape(Number.isInteger(value) ? value : value.toFixed(6)) + "</dd>").join("");
  const marks = report.bookmarks.map(mark => "<li><strong>" + timeLabel(mark.time) + " · " + escape(mark.title)
    + "</strong> (" + escape(mark.category) + ")<p>" + escape(mark.note) + "</p></li>").join("");
  const ranges = report.annotations.map(mark => "<li><strong>" + timeLabel(mark.start) + " → " + timeLabel(mark.end)
    + " · " + escape(mark.title) + "</strong><p>" + escape(mark.note) + "</p></li>").join("");
  const selection = report.selection ? timeLabel(report.selection.start) + " → " + timeLabel(report.selection.end) : "None";
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + "<title>SoundMap annotation report</title><style>body{font:16px/1.5 system-ui;max-width:48rem;margin:2rem auto;padding:0 1rem;overflow-wrap:anywhere}"
    + "dl{display:grid;grid-template-columns:minmax(8rem,1fr) 2fr;gap:.25rem 1rem}dd{margin:0}li p{white-space:pre-wrap}</style>"
    + "<main><h1>SoundMap annotation report</h1><p><strong>" + escape(meta.filename) + "</strong> · " + timeLabel(meta.duration)
    + " · " + meta.sampleRate + " Hz · " + meta.channels + " channels</p>"
    + "<h2>Analysis settings</h2><dl>" + settings + "</dl>"
    + "<h2>Sample statistics</h2>" + (stats ? "<dl>" + stats + "</dl>" : "<p>Analysis has not finished.</p>")
    + "<h2>Selection</h2><p>" + selection + "</p><h2>Bookmarks</h2>" + (marks ? "<ul>" + marks + "</ul>" : "<p>None</p>")
    + "<h2>Saved segments</h2>" + (ranges ? "<ul>" + ranges + "</ul>" : "<p>None</p>") + "</main></html>";
}

async function chartPng(paint, height) {
  const canvas = document.createElement("canvas");
  canvas.width = 1440;
  canvas.height = height;
  try {
    paint(canvas.getContext("2d"), canvas.width, canvas.height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("PNG encoding failed.")), "image/png");
    });
  } finally { canvas.width = canvas.height = 0; }
}

export function createExports(snapshot) {
  const controls = $("export-panel").querySelectorAll("[data-export]");
  const status = $("export-state");
  let busy = false;

  function refresh() {
    const current = snapshot();
    for (const control of controls) {
      control.disabled = busy || !current || control.dataset.export === "wav" && !current.report.selection;
    }
    if (!current) status.textContent = "";
  }

  for (const control of controls) control.onclick = async () => {
    const current = snapshot();
    if (!current || busy) return;
    const { track, wave, spectrogram, report } = current;
    busy = true;
    refresh();
    status.textContent = "Preparing export…";
    try {
      switch (control.dataset.export) {
        case "wave": {
          const image = await chartPng((ctx, width, height) => paintWave(ctx, width, height, wave.peaks, wave.sampleRate, wave.view), 360);
          download(image, "soundmap-waveform.png");
          break;
        }
        case "spec": {
          if (!spectrogram.spec) throw new Error("Wait for the spectrogram to finish.");
          const image = await chartPng((ctx, width, height) =>
            paintSpectrogram(ctx, width, height, spectrogram.spec, spectrogram.options), 480);
          download(image, "soundmap-spectrogram.png");
          break;
        }
        case "json": downloadJson(report, "soundmap-analysis.json"); break;
        case "bookmarks": downloadJson({ filename: track.metadata.filename, bookmarks: report.bookmarks }, "soundmap-bookmarks.json"); break;
        case "html": download(new Blob([annotationReport(report)], { type: "text/html;charset=utf-8" }), "soundmap-annotations.html"); break;
        case "wav": download(new Blob([encodeWav(track.buffer, report.selection)], { type: "audio/wav" }), "soundmap-selection.wav"); break;
      }
      status.textContent = "Download prepared.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      refresh();
    }
  };

  return { refresh };
}
