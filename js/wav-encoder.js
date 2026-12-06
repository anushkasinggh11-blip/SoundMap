import { clamp } from "./utilities.js";

export function encodeWav(buffer, range) {
  const rate = buffer.sampleRate;
  const channels = buffer.numberOfChannels;
  const start = clamp(Math.round(range.start * rate), 0, buffer.length);
  const end = clamp(Math.round(range.end * rate), start, buffer.length);
  if (end <= start) throw new Error("Choose a selection at least one sample long.");
  const bytes = (end - start) * channels * 2;
  const data = new DataView(new ArrayBuffer(44 + bytes));

  function tag(offset, text) {
    for (let i = 0; i < text.length; i++) data.setUint8(offset + i, text.charCodeAt(i));
  }
  tag(0, "RIFF");
  data.setUint32(4, bytes + 36, true);
  tag(8, "WAVE");
  tag(12, "fmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, channels, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * channels * 2, true);
  data.setUint16(32, channels * 2, true);
  data.setUint16(34, 16, true);
  tag(36, "data");
  data.setUint32(40, bytes, true);
  const sources = Array.from({ length: channels }, (_, channel) => buffer.getChannelData(channel));
  let offset = 44;
  for (let frame = start; frame < end; frame++) {
    for (const samples of sources) {
      const amplitude = clamp(samples[frame], -1, 1);
      data.setInt16(offset, Math.round(amplitude * (amplitude < 0 ? 32768 : 32767)), true);
      offset += 2;
    }
  }
  return data.buffer;
}
