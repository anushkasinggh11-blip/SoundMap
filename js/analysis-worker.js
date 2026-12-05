import { makeSpectrogram } from "./spectrogram-engine.js";

let samples, rate;
self.onmessage = ({ data }) => {
  if (data.kind === "audio") {
    samples = data.samples;
    rate = data.rate;
  } else if (data.kind === "spectrogram") {
    const { start, end, size, windowName, columns } = data;
    const spec = makeSpectrogram(samples, rate, start, end, size, windowName, columns);
    self.postMessage({ kind: "spectrogram", value: spec, revision: data.revision }, [spec.values.buffer]);
  }
};
