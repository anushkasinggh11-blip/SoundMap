import { clamp } from "./utilities.js";

let context;
export function audioContext() {
  context ??= new AudioContext();
  return context;
}

export function createPlayer() {
  let buffer, node, output, analyser;
  let cursor = 0;
  let anchor = 0;
  let rate = 1;
  let volume = .55;
  let frame = 0;
  let revision = 0;
  let segment;
  const listeners = new Set();

  function position() {
    if (!node) return cursor;
    const elapsed = Math.max(0, context.currentTime - anchor) * rate;
    if (segment?.loop) return segment.start + (cursor - segment.start + elapsed) % (segment.end - segment.start);
    return Math.min(segment?.end ?? buffer.duration, cursor + elapsed);
  }

  function state() {
    return { position: position(), duration: buffer?.duration ?? 0, playing: Boolean(node), looping: Boolean(node && segment?.loop), rate, volume };
  }

  function emit() {
    const value = state();
    for (const listener of listeners) listener(value);
  }

  function tick() {
    frame = 0;
    emit();
    if (node) frame = requestAnimationFrame(tick);
  }

  function detach() {
    revision++;
    if (node) {
      node.onended = null;
      node.stop();
      node.disconnect();
      node = null;
    }
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function gain() {
    if (!output) {
      output = audioContext().createGain();
      output.gain.value = volume;
      output.connect(context.destination);
    }
    return output;
  }

  function start(when = context.currentTime) {
    if (segment && (cursor >= segment.end || cursor < segment.start)) cursor = segment.start;
    else if (cursor >= buffer.duration) cursor = 0;
    node = context.createBufferSource();
    node.buffer = buffer;
    node.playbackRate.value = rate;
    node.connect(gain());
    if (analyser) node.connect(analyser);
    anchor = when;
    node.onended = () => {
      node.disconnect();
      node = null;
      cursor = segment?.end ?? buffer.duration;
      segment = null;
      cancelAnimationFrame(frame);
      frame = 0;
      emit();
    };
    if (segment?.loop) {
      node.loop = true;
      node.loopStart = segment.start;
      node.loopEnd = segment.end;
      node.start(when, cursor);
    } else if (segment) node.start(when, cursor, segment.end - cursor);
    else node.start(when, cursor);
    frame = requestAnimationFrame(tick);
    emit();
  }

  function seek(time) {
    const wasPlaying = Boolean(node);
    detach();
    cursor = clamp(time, 0, buffer?.duration ?? 0);
    if (segment && (cursor < segment.start || cursor >= segment.end)) segment = null;
    if (wasPlaying && cursor < buffer.duration) start();
    else emit();
  }

  async function play(when) {
    if (!buffer || node) return;
    const ctx = audioContext();
    const job = ++revision;
    await ctx.resume();
    if (job !== revision) return;
    start(Math.max(ctx.currentTime, when ?? ctx.currentTime));
  }

  return {
    state,
    play,
    async playRange(range, loop = false) {
      if (!buffer) return;
      const start = clamp(range.start, 0, buffer.duration);
      const end = clamp(range.end, start, buffer.duration);
      if (end - start < 1 / buffer.sampleRate) return;
      detach();
      segment = { start, end, loop };
      cursor = start;
      emit();
      await play();
    },
    analyser() {
      if (!analyser) {
        analyser = audioContext().createAnalyser();
        analyser.smoothingTimeConstant = 0;
        if (node) node.connect(analyser);
      }
      return analyser;
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(state());
      return () => listeners.delete(listener);
    },
    setBuffer(next) {
      detach();
      buffer = next;
      segment = null;
      cursor = 0;
      emit();
    },
    clearRange() {
      if (!segment) return;
      cursor = position();
      detach();
      segment = null;
      emit();
    },
    pause() { cursor = position(); detach(); emit(); },
    stop() { detach(); segment = null; cursor = 0; emit(); },
    seek,
    setVolume(value) {
      volume = clamp(value, 0, 1);
      if (output) output.gain.value = volume;
      emit();
    },
    setRate(value) {
      const time = position();
      rate = value;
      seek(time);
    },
  };
}
