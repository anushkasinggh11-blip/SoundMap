import { channelMetrics, compareSamples, frequencyProfile } from "./comparison-engine.js";

const tracks = new Map();
self.onmessage = ({ data }) => {
  if (data.kind === "track") {
    const track = data.track;
    if (!track) tracks.delete(data.key);
    else tracks.set(data.key, { ...track, profiles: new Map(), metrics: channelMetrics(track.channels) });
    return;
  }
  const entries = [...tracks.entries()].map(([key, track]) => {
    if (!track.profiles.has(data.size)) track.profiles.set(data.size, frequencyProfile(track.channels, data.size));
    return { key, rate: track.rate, metrics: track.metrics, bins: track.profiles.get(data.size) };
  });
  self.postMessage({ entries, difference: compareSamples(tracks.get("A"), tracks.get("B"), data.offset), revision: data.revision });
};
