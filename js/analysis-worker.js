import { scanAudio } from "./audio-statistics.js";
import { detectRegions } from "./region-detector.js";
import { makeSpectrogram } from "./spectrogram-engine.js";

let samples, rate, measured;
self.onmessage = ({ data }) => {
  if (data.kind === "audio") {
    samples = data.samples;
    rate = data.rate;
    measured = null;
  } else if (data.kind === "measure") {
    measured ??= scanAudio(samples, rate);
    const regions = detectRegions(measured.envelope, data.silence, data.activity);
    const { envelope, ...statistics } = measured;
    self.postMessage({ kind: "measure", value: { statistics, regions }, revision: data.revision });
  } else if (data.kind === "spectrogram") {
    const { start, end, size, windowName, columns } = data;
    const spec = makeSpectrogram(samples, rate, start, end, size, windowName, columns);
    self.postMessage({ kind: "spectrogram", value: spec, revision: data.revision }, [spec.values.buffer]);
  }
};
