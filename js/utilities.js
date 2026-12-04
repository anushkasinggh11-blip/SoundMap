export const $ = id => document.getElementById(id);
export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function timeLabel(time) {
  const ms = Math.max(0, Math.round(time * 1000));
  const minutes = String(Math.floor(ms / 60000)).padStart(2, "0");
  return minutes + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0")
    + "." + String(ms % 1000).padStart(3, "0");
}

export function fileSize(bytes) {
  return bytes < 1024 ? bytes + " B"
    : bytes < 1024 ** 2 ? (bytes / 1024).toFixed(1) + " KiB" : (bytes / 1024 ** 2).toFixed(1) + " MiB";
}

export function definitionList(node, entries) {
  node.replaceChildren(...entries.map(([label, value]) => {
    const row = el("div");
    row.append(el("dt", label), el("dd", value));
    return row;
  }));
}
