export function scanAudio(samples, rate) {
  const histogram = new Uint32Array(1001);
  const envelope = [];
  const block = Math.max(1, Math.round(.05 * rate));
  let peak = 0;
  let sum = 0;
  let energy = 0;
  let clipping = 0;
  for (let from = 0; from < samples.length; from += block) {
    const to = Math.min(samples.length, from + block);
    let windowEnergy = 0;
    let windowPeak = 0;
    for (let i = from; i < to; i++) {
      const value = Math.abs(samples[i]);
      windowEnergy += value * value;
      windowPeak = Math.max(windowPeak, value);
      sum += value;
      if (value >= 32767 / 32768) clipping++;
      histogram[Math.min(1000, Math.floor(value * 1000))]++;
    }
    energy += windowEnergy;
    peak = Math.max(peak, windowPeak);
    envelope.push({ start: from / rate, end: to / rate, rms: Math.sqrt(windowEnergy / (to - from)), peak: windowPeak });
  }
  return { peak, average: sum / samples.length, rms: Math.sqrt(energy / samples.length), clipping, histogram, envelope };
}

export function silenceShare(histogram, threshold) {
  const edge = Math.round(threshold * 1000);
  let silent = 0;
  let total = 0;
  for (let i = 0; i < histogram.length; i++) {
    total += histogram[i];
    if (i < edge) silent += histogram[i];
  }
  return total ? 100 * silent / total : 0;
}
