export const FILE_LIMIT = 64 * 1024 ** 2;
export const SAMPLE_LIMIT = 32_000_000;
const FALLBACK_RATE = 48000;

function waveHeader(bytes, totalBytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let format;
  let dataSize;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const tag = view.getUint32(offset);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (tag === 0x666d7420 && size >= 16 && start + 16 <= bytes.length) {
      const codec = view.getUint16(start, true);
      const channels = view.getUint16(start + 2, true);
      const sampleRate = view.getUint32(start + 4, true);
      const align = view.getUint16(start + 12, true);
      const bits = view.getUint16(start + 14, true);
      const pcm = codec === 1 || codec === 3;
      format = { sampleRate, bits: pcm ? bits : null, channels, align, pcm };
    }
    if (tag === 0x64617461) {
      if (size > totalBytes - start) throw new Error("The WAV data is truncated.");
      dataSize = size;
      if (format) break;
    }
    offset = start + size + (size % 2);
  }
  if (format?.pcm && format.align && dataSize !== undefined) {
    if (!dataSize) throw new Error("This WAV contains no samples.");
    if (Math.floor(dataSize / format.align) * format.channels > SAMPLE_LIMIT) {
      throw new Error("This WAV exceeds the decoded sample limit (32 million).");
    }
  }
  return { format: "WAV", rate: format?.sampleRate, bits: format?.bits };
}

export function identifyAudio(bytes, totalBytes) {
  function at(offset, length) {
    return String.fromCharCode(...bytes.subarray(offset, offset + length));
  }
  if (at(0, 4) === "RIFF" && at(8, 4) === "WAVE") return waveHeader(bytes, totalBytes);
  if (at(0, 4) === "OggS") {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const header = 27 + (bytes[26] ?? 0);
    if (at(header, 8) === "OpusHead") return { format: "Ogg Opus", rate: 48000 };
    if (at(header + 1, 6) === "vorbis" && header + 16 <= bytes.length) {
      return { format: "Ogg Vorbis", rate: view.getUint32(header + 12, true) };
    }
    return { format: "Ogg" };
  }
  if (at(4, 4) === "ftyp") return { format: "M4A / MP4" };
  const tagged = at(0, 3) === "ID3" && bytes.length >= 10;
  const tagBytes = tagged ? bytes.subarray(6, 10).reduce((length, byte) => length * 128 + (byte & 127), 0) : 0;
  const frame = tagged ? 10 + tagBytes + (bytes[5] & 16 ? 10 : 0) : 0;
  const first = bytes[frame];
  const sync = bytes[frame + 1];
  const config = bytes[frame + 2];
  if (first === 255 && (sync & 0xf6) === 0xf0) {
    const rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
    return { format: "AAC", rate: rates[(config >> 2) & 15] };
  }
  if (first === 255 && (sync & 0xe0) === 0xe0 && (sync & 6) && config !== undefined) {
    const version = (sync >> 3) & 3;
    const base = [44100, 48000, 32000][(config >> 2) & 3];
    const rate = version === 1 || !base ? undefined : base / (version === 3 ? 1 : version === 2 ? 2 : 4);
    return { format: (sync & 6) === 2 ? "MP3" : "MPEG audio", rate };
  }
  if (tagged) return { format: "ID3-tagged audio" };
  throw new Error("Choose a WAV, MP3, Ogg or AAC/M4A file.");
}

export async function loadAudio(file) {
  if (!file.size) throw new Error("This file is empty.");
  if (file.size > FILE_LIMIT) throw new Error("Choose an audio file up to 64 MiB.");
  const header = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
  const detected = identifyAudio(header, file.size);
  const sourceRate = detected.rate >= 8000 && detected.rate <= 192000 ? detected.rate : null;
  let buffer;
  try {
    const decoder = new OfflineAudioContext(1, 1, sourceRate ?? FALLBACK_RATE);
    buffer = await decoder.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("The browser could not decode this audio. Check the file and codec.");
  }
  if (!buffer.length) throw new Error("The decoded audio is empty.");
  if (buffer.length * buffer.numberOfChannels > SAMPLE_LIMIT) throw new Error("The decoded audio exceeds 32 million samples.");
  return { file, buffer, metadata: {
    filename: file.name, format: detected.format, bytes: file.size,
    duration: buffer.duration, sampleRate: buffer.sampleRate, channels: buffer.numberOfChannels,
    sourceRate, bitDepth: detected.bits ?? null,
  } };
}
