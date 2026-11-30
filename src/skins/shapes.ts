// small helpers that write svg path data, so a skin can say "a circle here" and stay plain data.
import type { Layer } from "./types.ts";

const f = (n: number) => +n.toFixed(2);

export const circle = (cx: number, cy: number, r: number) =>
  `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;

export const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${f(cx - rx)} ${f(cy)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0Z`;

export function rect(x: number, y: number, w: number, h: number, r = 0) {
  const k = Math.min(r, w / 2, h / 2);
  if (!k) return `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`;
  return `M${f(x + k)} ${f(y)}h${f(w - 2 * k)}a${f(k)} ${f(k)} 0 0 1 ${f(k)} ${f(k)}v${f(h - 2 * k)}a${f(k)} ${f(k)} 0 0 1 ${f(-k)} ${f(k)}h${f(-(w - 2 * k))}a${f(k)} ${f(k)} 0 0 1 ${f(-k)} ${f(-k)}v${f(-(h - 2 * k))}a${f(k)} ${f(k)} 0 0 1 ${f(k)} ${f(-k)}Z`;
}

export const poly = (...xy: number[]) => {
  let d = "";
  for (let i = 0; i < xy.length; i += 2) d += `${i ? "L" : "M"}${f(xy[i])} ${f(xy[i + 1])}`;
  return d + "Z";
};

/** a star with `n` points */
export function star(cx: number, cy: number, outer: number, inner: number, n = 5, turn = -Math.PI / 2) {
  const xy: number[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? inner : outer, a = turn + (i * Math.PI) / n;
    xy.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  return poly(...xy);
}

/** `n` round petals of radius `pr` set `r` out from the middle */
export function petals(cx: number, cy: number, r: number, pr: number, n: number, stretch = 1.6) {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    // each petal is an ellipse pointing out from the middle, drawn as two arcs
    const ux = Math.cos(a), uy = Math.sin(a);
    const ax = x - ux * pr * stretch, ay = y - uy * pr * stretch, bx = x + ux * pr * stretch, by = y + uy * pr * stretch;
    d += `M${f(ax)} ${f(ay)}A${f(pr * stretch)} ${f(pr)} ${f((a * 180) / Math.PI)} 0 1 ${f(bx)} ${f(by)}A${f(pr * stretch)} ${f(pr)} ${f((a * 180) / Math.PI)} 0 1 ${f(ax)} ${f(ay)}Z`;
  }
  return d;
}

/** a soft curve through three points, for smiles and stems */
export const curve = (x1: number, y1: number, cx: number, cy: number, x2: number, y2: number) =>
  `M${f(x1)} ${f(y1)}Q${f(cx)} ${f(cy)} ${f(x2)} ${f(y2)}`;

/** a teardrop pointing up */
export const drop = (cx: number, cy: number, r: number) =>
  `M${f(cx)} ${f(cy - r * 1.9)}C${f(cx + r * 0.6)} ${f(cy - r)} ${f(cx + r)} ${f(cy - r * 0.4)} ${f(cx + r)} ${f(cy)}A${f(r)} ${f(r)} 0 1 1 ${f(cx - r)} ${f(cy)}C${f(cx - r)} ${f(cy - r * 0.4)} ${f(cx - r * 0.6)} ${f(cy - r)} ${f(cx)} ${f(cy - r * 1.9)}Z`;

/** two shiny eyes, rosy cheeks and a smile: every critter is a friendly one */
export function face(cx: number, cy: number, s: number, ink: string, cheek: string, wide = 1): Layer[] {
  const e = 9 * s * wide;
  return [
    { d: circle(cx - e, cy, 5.2 * s) + circle(cx + e, cy, 5.2 * s), fill: ink },
    { d: circle(cx - e + 1.8 * s, cy - 1.8 * s, 1.8 * s) + circle(cx + e + 1.8 * s, cy - 1.8 * s, 1.8 * s), fill: "#ffffff" },
    { d: ellipse(cx - e - 5 * s, cy + 7 * s, 4 * s, 2.6 * s) + ellipse(cx + e + 5 * s, cy + 7 * s, 4 * s, 2.6 * s), fill: cheek, alpha: 0.7 },
    { d: curve(cx - 5 * s, cy + 7 * s, cx, cy + 12 * s, cx + 5 * s, cy + 7 * s), stroke: ink, width: 2.6 * s },
  ];
}

/** a curl going out from the middle, as a line to stroke */
export function spiral(cx: number, cy: number, r: number, turns = 2.2) {
  let d = `M${f(cx)} ${f(cy)}`;
  const n = Math.round(turns * 24);
  for (let i = 1; i <= n; i++) {
    const k = i / n, a = k * turns * 2 * Math.PI;
    d += `L${f(cx + Math.cos(a) * r * k)} ${f(cy + Math.sin(a) * r * k)}`;
  }
  return d;
}

/** a line to stroke through these points */
export const line = (...xy: number[]) => {
  let d = "";
  for (let i = 0; i < xy.length; i += 2) d += `${i ? "L" : "M"}${f(xy[i])} ${f(xy[i + 1])}`;
  return d;
};
