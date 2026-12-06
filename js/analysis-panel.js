import { silenceShare } from "./audio-statistics.js";
import { $, definitionList, el, timeLabel } from "./utilities.js";

const PAGE_SIZE = 12;
const names = { silent: "Silent", low: "Low activity", high: "High activity", transient: "Sudden change" };

export function createAnalysisPanel(measure, player, waveform, selectRange) {
  const silence = $("silence-threshold");
  const activity = $("activity-threshold");
  const status = $("audio-analysis-state");
  const list = $("region-list");
  const previous = $("previous-regions");
  const next = $("next-regions");
  let metadata, result, timer, revision = 0, page = 0;

  function stats() {
    if (!result) return null;
    const { peak, average, rms, clipping, histogram } = result.statistics;
    return { peak, maximum: peak, average, rms, clipping, silenceShare: silenceShare(histogram, Number(silence.value)) };
  }

  function paintStatistics() {
    const m = metadata;
    const values = stats();
    definitionList($("audio-statistics"), values ? [
      ["Duration", timeLabel(m.duration)], ["Sample rate", m.sampleRate + " Hz"], ["Channels", m.channels],
      ["Peak / max amplitude", values.peak.toFixed(4)], ["Mean |amplitude|", values.average.toFixed(4)],
      ["RMS amplitude", values.rms.toFixed(4)], ["Estimated silence", values.silenceShare.toFixed(2) + "%"],
      ["Near-full-scale samples", values.clipping.toLocaleString()],
    ] : []);
  }

  function jump(region) {
    selectRange(region);
    player.seek(region.start);
  }

  function paintRegions() {
    const count = result?.regions.length ?? 0;
    const start = page * PAGE_SIZE;
    const end = Math.min(count, start + PAGE_SIZE);
    previous.disabled = start === 0;
    next.disabled = end >= count;
    $("region-count").value = count ? (start + 1) + "–" + end + " of " + count : (result ? "No regions meet these settings." : "");
    const rows = result?.regions.slice(start, end) ?? [];
    waveform.setRegions(rows);
    list.replaceChildren(...rows.map(region => {
      const seek = el("button", names[region.type] + " · " + timeLabel(region.start));
      seek.type = "button";
      seek.onclick = () => jump(region);
      const listen = el("button", "Preview");
      listen.type = "button";
      listen.onclick = () => { jump(region); player.playRange(region).catch(error => { status.textContent = error.message; }); };
      const row = el("li");
      row.append(seek, el("span", timeLabel(region.end - region.start) + " · RMS " + region.rms.toFixed(3), "hint time"), listen);
      return row;
    }));
  }

  function refresh() {
    clearTimeout(timer);
    $("silence-value").value = Number(silence.value).toFixed(3);
    $("activity-value").value = Number(activity.value).toFixed(2);
    const job = ++revision;
    if (!metadata) return;
    paintStatistics();
    status.textContent = "Measuring audio activity…";
    timer = setTimeout(() => {
      measure({ silence: Number(silence.value), activity: Number(activity.value), revision: job }, (value, ready) => {
        if (ready !== revision) return;
        result = value;
        page = 0;
        status.textContent = "Measured from the loaded audio.";
        paintStatistics();
        paintRegions();
      });
    }, 100);
  }

  silence.oninput = activity.oninput = refresh;
  previous.onclick = () => { page--; paintRegions(); };
  next.onclick = () => { page++; paintRegions(); };
  refresh();
  return {
    setAudio(nextMetadata) {
      metadata = nextMetadata;
      result = null;
      page = 0;
      paintStatistics();
      paintRegions();
      status.textContent = metadata ? "Measuring audio activity…" : "Load audio to measure it.";
      refresh();
    },
    refresh,
    snapshot: () => ({ stats: stats(), regions: result?.regions ?? [] }),
  };
}
