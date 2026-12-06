export function detectRegions(envelope, silence, activity) {
  const regions = [];
  let previous;
  let group;
  function finish() {
    if (group.end - group.start >= .075 || group.type === "transient") {
      regions.push({
        start: group.start, end: group.end, type: group.type,
        rms: Math.sqrt(group.energy / (group.end - group.start)), peak: group.peak,
      });
    }
  }
  for (const window of envelope) {
    const type = previous && Math.abs(previous.rms - window.rms) >= activity ? "transient"
      : window.rms < silence ? "silent" : window.rms >= activity ? "high" : "low";
    const energy = window.rms ** 2 * (window.end - window.start);
    if (group?.type === type) {
      group.end = window.end;
      group.energy += energy;
      group.peak = Math.max(group.peak, window.peak);
    } else {
      if (group) finish();
      group = { start: window.start, end: window.end, type, energy, peak: window.peak };
    }
    previous = window;
  }
  if (group) finish();
  return regions;
}
