// the eight maps, from one short walk to two paths that cross. each is a 12 by 12 board in tiles;
// paths start just off the board and end at home. the build spots are worked out from the paths.
import { spotsFor } from "../engine/path.ts";
import type { CritterKind, Group, MapDef, Pt, Wave } from "../engine/types.ts";

const KIND: Record<string, CritterKind> = { n: "normal", q: "quick", t: "tough", f: "flyer", b: "boss" };
const GAP: Record<CritterKind, number> = { normal: 1.0, quick: 0.6, tough: 1.6, flyer: 1.0, boss: 2 };

/** "8n 4q" is eight normal critters, then four quick ones. "1b" is the big one */
export function wave(spec: string): Wave {
  return spec.split(/\s+/).filter(Boolean).map((part): Group => {
    const m = /^(\d+)([nqtfb])$/.exec(part);
    if (!m) throw Error(`bad wave part ${part}`);
    const kind = KIND[m[2]];
    return { kind, count: Number(m[1]), gap: GAP[kind] };
  });
}

const p = (...xy: number[]): Pt[] => {
  const out: Pt[] = [];
  for (let i = 0; i < xy.length; i += 2) out.push({ x: xy[i], y: xy[i + 1] });
  return out;
};

interface Draft { id: string; name: string; paths: Pt[][]; spots: number; waves: string[]; coins: number; snacks?: number; ramp: number }

const DRAFTS: Draft[] = [
  {
    id: "first-steps", name: "first steps", coins: 150, ramp: 0.06,
    paths: [p(-1, 2.5, 7.5, 2.5, 7.5, 8.5, 3.5, 8.5)], spots: 8,
    waves: ["5n", "8n", "5n 4q", "10n", "6n 2t 1b"],
  },
  {
    id: "long-bend", name: "the long bend", coins: 150, ramp: 0.1,
    paths: [p(-1, 1.5, 9.5, 1.5, 9.5, 6.5, 2.5, 6.5, 2.5, 10.5)], spots: 9,
    waves: ["6n", "6n 4q", "10n 2t", "8q 4n", "4t 6n", "8n 3t 1b"],
  },
  {
    id: "zigzag", name: "zigzag", coins: 150, ramp: 0.12,
    paths: [p(1.5, -1, 1.5, 9.5, 4.5, 9.5, 4.5, 2.5, 7.5, 2.5, 7.5, 9.5, 10.5, 9.5, 10.5, 4.5)], spots: 11,
    waves: ["6n", "8n 4q", "5f 6n", "3t 8q", "12n 4f", "4t 6q 4f", "10n 4t 1b"],
  },
  {
    id: "snail-shell", name: "the snail shell", coins: 150, ramp: 0.3,
    paths: [p(-1, 1.5, 10.5, 1.5, 10.5, 10.5, 1.5, 10.5, 1.5, 4.5, 7.5, 4.5, 7.5, 7.5, 4.5, 7.5)], spots: 12,
    waves: ["10n", "8q 6n", "6f 6n", "5t 8n", "12q", "6t 6f", "14n 4t", "8f 8q 1b"],
  },
  {
    id: "two-roads", name: "two roads", coins: 170, ramp: 0.2,
    paths: [p(-1, 2.5, 6.5, 2.5, 6.5, 6.5, 9.5, 6.5, 9.5, 10.5), p(-1, 10.5, 3.5, 10.5, 3.5, 6.5, 6.5, 6.5, 9.5, 6.5, 9.5, 10.5)], spots: 12,
    waves: ["8n", "6n 4q", "6f 8n", "4t 10q", "12n 6f", "6t 8n", "10q 6f 4t", "12n 6t 1b"],
  },
  {
    id: "meeting", name: "the meeting place", coins: 170, ramp: 0.32,
    paths: [p(2.5, -1, 2.5, 4.5, 6.5, 4.5, 6.5, 9.5, 9.5, 9.5), p(10.5, -1, 10.5, 4.5, 6.5, 4.5, 6.5, 9.5, 9.5, 9.5)], spots: 12,
    waves: ["10n", "10q", "8n 6f", "6t 8n", "12q 4t", "8f 8n", "8t 8q", "14n 8f", "10t 6q 1b"],
  },
  {
    id: "criss-cross", name: "criss-cross", coins: 170, ramp: 0.4,
    paths: [p(-1, 3.5, 8.5, 3.5, 8.5, 8.5, 4.5, 8.5, 4.5, 0.9)], spots: 12,
    waves: ["10n", "8q 6n", "6f 8n", "6t 6q", "14n", "8f 6t", "12q 6n", "8t 8f", "16n 6t 1b"],
  },
  {
    id: "big-day", name: "the big day", coins: 220, ramp: 0.24,
    paths: [p(-1, 3.5, 9.5, 3.5, 9.5, 9.5, 6.5, 9.5), p(2.5, -1, 2.5, 6.5, 6.5, 6.5, 6.5, 9.5)], spots: 13,
    waves: ["10n", "8q 6n", "8f 8n", "6t 10q", "16n 4t", "10f 8q", "8t 8n 6f", "14q 8t", "16n 8f 6t", "12t 10q 1b 1b"],
  },
];

export interface MapInfo extends MapDef { name: string }

export const MAPS: MapInfo[] = DRAFTS.map((d) => ({
  id: d.id,
  name: d.name,
  paths: d.paths,
  spots: spotsFor(d.paths, d.spots),
  waves: d.waves.map(wave),
  coins: d.coins,
  snacks: d.snacks ?? 10,
  ramp: d.ramp,
}));

export const mapById = (id: string) => MAPS.find((m) => m.id === id);
