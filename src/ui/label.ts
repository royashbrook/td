// where the label over an open ring goes. kept apart from the screen so it can be tested on its own

export type Pos = { x: number; y: number };
export type Box = { l: number; t: number; r: number; b: number };
/** a place for the label: its middle across, and its top */
export type Place = { x: number; top: number };

/** the square of `half` either way round a point */
export const around = (p: Pos, half: number): Box => ({ l: p.x - half, t: p.y - half, r: p.x + half, b: p.y + half });

/**
 * every place in the stage the label fits whole, `m` in from each edge, nearest `near` first. the usual
 * places in the middle are tried before these
 */
export function anywhere(stage: { w: number; h: number }, near: Pos, w: number, h: number, m = 4, step = 8): Place[] {
  const out: (Place & { far: number })[] = [];
  const left = w / 2 + m, right = Math.max(left, stage.w - w / 2 - m);
  for (let top = m; top <= stage.h - h - m; top += step)
    for (let x = left; x <= right; x += step) out.push({ x, top, far: Math.hypot(x - near.x, top + h / 2 - near.y) });
  return out.sort((a, b) => a.far - b.far).map(({ x, top }) => ({ x, top }));
}

export type LabelScene = {
  /** the label's own size */
  w: number;
  h: number;
  /** the usual places, best first (above the board, under it, its top or bottom edge, all in the middle) */
  usual: Place[];
  /** the rest of the stage, best first */
  rest: Place[];
  /** the ring's buttons */
  buttons: Box[];
  /** the call, while one is up */
  call: Box | null;
  /** every build spot, which of them has a tower, which one was tapped, and how big a spot is */
  spots: Pos[];
  built: boolean[];
  selected: number;
  spotSize: number;
};

/**
 * the label never hides a ring button. first, the usual place the label has always taken, if nothing is
 * under it there. else the place anywhere, 4px clear, that hides nothing; with no such place, the one that
 * hides the fewest towers, then empty spots, then the call. never a ring button
 */
export function placeLabel(s: LabelScene): Place {
  const { w, h } = s;
  const hits = (p: Place, o: Box, m: number) => p.x - w / 2 - m < o.r && p.x + w / 2 + m > o.l && p.top - m < o.b && p.top + h + m > o.t;
  const half = s.spotSize / 2;
  // the tapped spot counts as a tower: the label never hides what was tapped
  const towers = s.spots.filter((_, i) => i === s.selected || s.built[i]).map((p) => around(p, half));
  const empty = s.spots.filter((_, i) => i !== s.selected && !s.built[i]).map((p) => around(p, half));
  const call = s.call;
  // the usual places, measured as they always were (a ring button 1px off is not in the way, a call takes
  // its rows and 4px either side), kept if nothing is under them: no ring button, call, tower or empty spot
  const clear = (p: Place) =>
    !s.buttons.some((o) => hits(p, o, 0)) && (!call || p.top + h <= call.t - 4 || p.top >= call.b + 4) &&
    !towers.some((o) => hits(p, o, 0)) && !empty.some((o) => hits(p, o, 0));
  for (const p of s.usual) if (clear(p)) return p;
  // anywhere else, 4px clear
  const m = 4;
  const places = [...s.usual, ...s.rest];
  let best: Place | undefined, fewest = Infinity;
  for (const p of places) {
    if (s.buttons.some((o) => hits(p, o, m)) || (call && hits(p, call, m))) continue;
    let n = 0;
    for (const o of towers) if (hits(p, o, m)) n += 100;
    for (const o of empty) if (hits(p, o, m)) n += 1;
    if (n < fewest) [best, fewest] = [p, n];
    if (!n) break;
  }
  return best ?? places.find((p) => !s.buttons.some((o) => hits(p, o, m))) ?? s.usual[0];
}
