import { BOARD, PATH_HALF, SPOT_RADIUS, SPOT_SPACING } from "./rules.ts";
import type { Pt } from "./types.ts";

export interface Track {
  points: Pt[];
  /** distance to the start of each segment */
  at: number[];
  length: number;
}

export function track(points: Pt[]): Track {
  const at: number[] = [];
  let length = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    at.push(length);
    length += Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
  }
  return { points, at, length };
}

/** where a walker is, `d` along the track and `off` to its left, and which way it faces */
export function along(t: Track, d: number, off = 0): { x: number; y: number; dx: number; dy: number } {
  const clamped = Math.max(0, Math.min(t.length, d));
  let i = t.at.length - 1;
  while (i > 0 && t.at[i] > clamped) i--;
  const a = t.points[i], b = t.points[i + 1];
  const seg = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const dx = (b.x - a.x) / seg, dy = (b.y - a.y) / seg;
  const k = clamped - t.at[i];
  return { x: a.x + dx * k - dy * off, y: a.y + dy * k + dx * off, dx, dy };
}

/** the shortest distance from a point to a track */
export function distanceTo(t: Track, p: Pt): number {
  let best = Infinity;
  for (let i = 0; i + 1 < t.points.length; i++) {
    const a = t.points[i], b = t.points[i + 1];
    const vx = b.x - a.x, vy = b.y - a.y;
    const len2 = vx * vx + vy * vy || 1;
    const k = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / len2));
    best = Math.min(best, Math.hypot(p.x - (a.x + vx * k), p.y - (a.y + vy * k)));
  }
  return best;
}

/** how much of the tracks a tower at `p` with this range would see, in tiles of walking */
export function coverage(tracks: Track[], p: Pt, range: number, step = 0.1): number {
  let seen = 0;
  for (const t of tracks)
    for (let d = 0; d <= t.length; d += step) {
      const q = along(t, d);
      if (q.x < 0 || q.y < 0 || q.x > BOARD || q.y > BOARD) continue;
      if (Math.hypot(q.x - p.x, q.y - p.y) <= range) seen += step;
    }
  return seen;
}

/**
 * the build spots for a map, worked out from its paths so every one is clear of the path, on the
 * board, away from home and the others, and the best-placed ones come first. the same paths always
 * give the same spots.
 */
export function spotsFor(paths: Pt[][], count: number): Pt[] {
  const tracks = paths.map(track);
  const home = paths[0][paths[0].length - 1];
  const candidates: { p: Pt; score: number }[] = [];
  for (let y = 0; y < BOARD; y++)
    for (let x = 0; x < BOARD; x++) {
      const p = { x: x + 0.5, y: y + 0.5 };
      const near = Math.min(...tracks.map((t) => distanceTo(t, p)));
      if (near < PATH_HALF + SPOT_RADIUS + 0.12 || near > 1.6) continue;
      if (Math.hypot(p.x - home.x, p.y - home.y) < 1.7) continue;
      candidates.push({ p, score: coverage(tracks, p, 2.3) });
    }
  candidates.sort((a, b) => b.score - a.score || a.p.y - b.p.y || a.p.x - b.p.x);
  const chosen: Pt[] = [];
  for (const c of candidates) {
    if (chosen.length >= count) break;
    if (chosen.every((q) => Math.hypot(q.x - c.p.x, q.y - c.p.y) >= SPOT_SPACING)) chosen.push(c.p);
  }
  // read in order down the board, so spot numbers mean something to a person reading a save
  return chosen.sort((a, b) => a.y - b.y || a.x - b.x);
}
