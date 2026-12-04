export function sampleSeries(buffer, channel = "mix") {
  if (channel !== "mix") return buffer.getChannelData(Number(channel));
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);
  const mix = new Float32Array(buffer.length);
  const channels = buffer.numberOfChannels;
  for (let channelIndex = 0; channelIndex < channels; channelIndex++) {
    const samples = buffer.getChannelData(channelIndex);
    for (let i = 0; i < samples.length; i++) mix[i] += samples[i] / channels;
  }
  return mix;
}
