// a game in progress, to and from plain text. everything is checked on the way back in and a save
// that is not exactly right is refused whole: a half-read game is worse than a fresh one.
import { MAX_LEVEL } from "./rules.ts";
import { layoutOf } from "./sim.ts";
import { CRITTER_KINDS, TOWER_KINDS, type Critter, type MapDef, type Phase, type Shot, type Spawn, type Tower, type World } from "./types.ts";

export const RUN_VERSION = 1;

export function saveWorld(w: World): string {
  return JSON.stringify(w);
}

/** a game saved on a map whose layout has since changed: it cannot be played on, but it is no fault */
export function staleLayout(raw: string, maps: readonly MapDef[]): boolean {
  try {
    const v = JSON.parse(raw);
    const map = maps.find((m) => m.id === v?.map);
    return v?.v === RUN_VERSION && !!map && v.layout !== layoutOf(map);
  } catch {
    return false;
  }
}

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const int = (v: unknown, lo = 0, hi = Number.MAX_SAFE_INTEGER): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const obj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const PHASES: Phase[] = ["ready", "wave", "won", "lost"];

/** the world in this text, if it is a whole, sensible game on one of these maps */
export function loadWorld<M extends MapDef>(raw: string, maps: readonly M[]): { world: World; map: M } | null {
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!obj(v) || v.v !== RUN_VERSION) return null;
  const map = maps.find((m) => m.id === v.map);
  if (!map || v.layout !== layoutOf(map)) return null;
  if (!int(v.seed, 0, 0xffffffff) || !int(v.rng, 0, 0xffffffff) || !int(v.step)) return null;
  if (typeof v.phase !== "string" || !PHASES.includes(v.phase as Phase)) return null;
  if (!int(v.coins) || !int(v.snacks, 0, map.snacks) || !int(v.wave, 0, map.waves.length) || !int(v.nextId, 1)) return null;
  if (!Array.isArray(v.pending) || !Array.isArray(v.critters) || !Array.isArray(v.towers) || !Array.isArray(v.shots)) return null;
  // a game saved before waves remembered their snacks counts from where it picks up
  const waveSnacks = v.waveSnacks === undefined ? v.snacks : v.waveSnacks;
  if (!int(waveSnacks, v.snacks, map.snacks)) return null;

  const pending: Spawn[] = [];
  for (const s of v.pending) {
    if (!obj(s) || !int(s.at) || !int(s.path, 0, map.paths.length - 1) || !num(s.hp) || s.hp <= 0) return null;
    if (!CRITTER_KINDS.includes(s.kind as never)) return null;
    pending.push({ at: s.at, kind: s.kind as Spawn["kind"], path: s.path, hp: s.hp });
  }
  const critters: Critter[] = [];
  for (const c of v.critters) {
    if (!obj(c) || !int(c.id, 1) || !int(c.path, 0, map.paths.length - 1) || !CRITTER_KINDS.includes(c.kind as never)) return null;
    if (!num(c.d) || c.d < 0 || !num(c.off) || Math.abs(c.off) > 0.5 || !num(c.hp) || !num(c.max) || c.hp <= 0 || c.hp > c.max) return null;
    if (!int(c.slowUntil) || !num(c.slowBy) || c.slowBy <= 0 || c.slowBy > 1) return null;
    critters.push({ id: c.id, kind: c.kind as Critter["kind"], path: c.path, d: c.d, off: c.off, hp: c.hp, max: c.max, slowUntil: c.slowUntil, slowBy: c.slowBy });
  }
  const towers: Tower[] = [];
  for (const t of v.towers) {
    if (!obj(t) || !int(t.spot, 0, map.spots.length - 1) || !TOWER_KINDS.includes(t.kind as never) || !int(t.level, 0, MAX_LEVEL)) return null;
    if (!int(t.spent, 1) || !int(t.cool) || !num(t.aim) || !int(t.fired, -999)) return null;
    if (towers.some((x) => x.spot === t.spot)) return null;
    towers.push({ spot: t.spot, kind: t.kind as Tower["kind"], level: t.level, spent: t.spent, cool: t.cool, aim: t.aim, fired: t.fired });
  }
  const shots: Shot[] = [];
  for (const s of v.shots) {
    if (!obj(s) || !int(s.id, 1) || !TOWER_KINDS.includes(s.kind as never) || !int(s.target, 0)) return null;
    if (![s.x, s.y, s.tx, s.ty, s.speed, s.dmg, s.area].every(num)) return null;
    shots.push({ id: s.id, kind: s.kind as Shot["kind"], x: s.x as number, y: s.y as number, target: s.target, tx: s.tx as number, ty: s.ty as number, speed: s.speed as number, dmg: s.dmg as number, area: s.area as number });
  }
  const world: World = {
    v: RUN_VERSION, map: map.id, layout: v.layout as string, seed: v.seed, rng: v.rng, step: v.step, phase: v.phase as Phase,
    coins: v.coins, snacks: v.snacks, wave: v.wave, waveSnacks, pending, critters, towers, shots, nextId: v.nextId,
  };
  return { world, map };
}
