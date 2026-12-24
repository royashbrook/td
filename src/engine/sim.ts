// the game itself: plain data in, plain data out, one fixed step at a time. nothing here reads the
// clock, the screen or the skin, so the same seed and the same taps always play the same game.
import { along, track, type Track } from "./path.ts";
import { roll } from "./rng.ts";
import { CRITTERS, DT, GROUP_PAUSE, HZ, MAX_LEVEL, REFUND, TOWERS, starsFor, waveBonus, waveToughness } from "./rules.ts";
import type { Critter, Ev, MapDef, Tower, TowerKind, World } from "./types.ts";

const tracks = new WeakMap<MapDef, Track[]>();
export function tracksOf(map: MapDef): Track[] {
  let t = tracks.get(map);
  if (!t) tracks.set(map, (t = map.paths.map(track)));
  return t;
}
export const homeOf = (map: MapDef) => map.paths[0][map.paths[0].length - 1];

/**
 * a short fingerprint of everything a game in progress depends on in its map: the paths, the spots,
 * the waves, the coins, the snacks and the ramp. a saved game only loads on the same layout
 */
export function layoutOf(map: MapDef): string {
  const s = JSON.stringify([map.id, map.paths, map.spots, map.waves, map.coins, map.snacks, map.ramp]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
}

export function createWorld(map: MapDef, seed: number): World {
  return {
    v: 1,
    map: map.id,
    layout: layoutOf(map),
    seed: seed >>> 0,
    rng: seed >>> 0,
    step: 0,
    phase: "ready",
    coins: map.coins,
    snacks: map.snacks,
    wave: 0,
    waveSnacks: map.snacks,
    pending: [],
    critters: [],
    towers: [],
    shots: [],
    nextId: 1,
  };
}

function random(w: World): number {
  const [value, next] = roll(w.rng);
  w.rng = next;
  return value;
}

export function critterAt(map: MapDef, c: Critter) {
  return along(tracksOf(map)[c.path], c.d, c.off);
}
/** how far a critter still has to walk: the smallest is the one to shoo first */
const left = (map: MapDef, c: Critter) => tracksOf(map)[c.path].length - c.d;

// ---------------------------------------------------------------- what a player can do

export const towerAt = (w: World, spot: number) => w.towers.find((t) => t.spot === spot);
export const ended = (w: World) => w.phase === "won" || w.phase === "lost";

export function canBuild(w: World, map: MapDef, spot: number, kind: TowerKind): boolean {
  return !ended(w) && spot >= 0 && spot < map.spots.length && !towerAt(w, spot) && w.coins >= TOWERS[kind].cost;
}
export function build(w: World, map: MapDef, spot: number, kind: TowerKind): boolean {
  if (!canBuild(w, map, spot, kind)) return false;
  const cost = TOWERS[kind].cost;
  w.coins -= cost;
  w.towers.push({ spot, kind, level: 0, spent: cost, cool: 0, aim: -Math.PI / 2, fired: -999 });
  w.towers.sort((a, b) => a.spot - b.spot);
  return true;
}
export function upgradeCost(t: Tower): number | null {
  return t.level >= MAX_LEVEL ? null : TOWERS[t.kind].up[t.level];
}
export function canUpgrade(w: World, spot: number): boolean {
  const t = towerAt(w, spot);
  const cost = t && upgradeCost(t);
  return !ended(w) && !!t && cost !== null && cost !== undefined && w.coins >= cost;
}
export function upgrade(w: World, spot: number): boolean {
  if (!canUpgrade(w, spot)) return false;
  const t = towerAt(w, spot)!;
  const cost = upgradeCost(t)!;
  w.coins -= cost;
  t.spent += cost;
  t.level++;
  return true;
}
export const refundOf = (t: Tower) => Math.floor(t.spent * REFUND);
export function sell(w: World, spot: number): boolean {
  const t = towerAt(w, spot);
  if (!t || ended(w)) return false;
  w.coins += refundOf(t);
  w.towers = w.towers.filter((x) => x !== t);
  return true;
}
/**
 * the next wave can start only once the board is clear: the button is never lit while critters are
 * still walking, so pressing it whenever it lights can never hurt
 */
export function canStartWave(w: World, map: MapDef): boolean {
  return w.phase === "ready" && w.pending.length === 0 && w.critters.length === 0 && w.wave < map.waves.length;
}
export function startWave(w: World, map: MapDef): boolean {
  if (!canStartWave(w, map)) return false;
  const n = w.wave;
  let t = 0, i = 0;
  for (const g of map.waves[n]) {
    const base = CRITTERS[g.kind].hp * waveToughness(n, map.ramp);
    for (let j = 0; j < g.count; j++) {
      w.pending.push({ at: w.step + Math.round((t + j * g.gap) * HZ), kind: g.kind, path: i++ % map.paths.length, hp: Math.round(base * 10) / 10 });
    }
    t += (g.count - 1) * g.gap + GROUP_PAUSE;
  }
  w.wave++;
  w.waveSnacks = w.snacks;
  w.phase = "wave";
  return true;
}
export const stars = (w: World, map: MapDef) => (w.phase === "won" ? starsFor(w.snacks, map.snacks) : 0);

// ---------------------------------------------------------------- one step

export function inRange(map: MapDef, t: Tower, c: Critter): boolean {
  const rule = TOWERS[t.kind];
  if (CRITTERS[c.kind].flies && !rule.air) return false;
  const s = map.spots[t.spot], p = critterAt(map, c);
  return Math.hypot(p.x - s.x, p.y - s.y) <= rule.range[t.level];
}

/** the critter in reach that is nearest home, so a tower always helps where it matters most */
export function targetOf(w: World, map: MapDef, t: Tower): Critter | undefined {
  let best: Critter | undefined, bestLeft = Infinity;
  for (const c of w.critters) {
    // one already shooed this step is going poof: no tower spends its go on it
    if (c.hp <= 0 || !inRange(map, t, c)) continue;
    const l = left(map, c);
    if (l < bestLeft) { best = c; bestLeft = l; }
  }
  return best;
}

function shoo(w: World, c: Critter, dmg: number) {
  c.hp = Math.max(0, Math.round((c.hp - dmg) * 1000) / 1000);
}

export function step(w: World, map: MapDef): Ev[] {
  const ev: Ev[] = [];
  if (ended(w)) return ev;

  // out they come
  while (w.pending.length && w.pending[0].at <= w.step) {
    const s = w.pending.shift()!;
    const c: Critter = { id: w.nextId++, kind: s.kind, path: s.path, d: 0, off: (random(w) - 0.5) * 0.26, hp: s.hp, max: s.hp, slowUntil: 0, slowBy: 1 };
    w.critters.push(c);
    ev.push({ t: "spawn", id: c.id, kind: c.kind });
  }

  // the towers
  for (const t of w.towers) {
    if (t.cool > 0) { t.cool--; continue; }
    const rule = TOWERS[t.kind];
    const spot = map.spots[t.spot];
    if (t.kind === "slow") {
      const near = w.critters.filter((c) => inRange(map, t, c));
      if (!near.length) continue;
      for (const c of near) {
        const by = rule.slowBy[t.level];
        if (c.slowUntil <= w.step || by <= c.slowBy) c.slowBy = by;
        c.slowUntil = w.step + Math.round(rule.slowFor * HZ);
        if (rule.dmg[t.level]) shoo(w, c, rule.dmg[t.level]);
      }
      t.cool = Math.round(rule.reload[t.level] * HZ) - 1;
      t.fired = w.step;
      ev.push({ t: "pulse", spot: t.spot, r: rule.range[t.level] });
      continue;
    }
    const target = targetOf(w, map, t);
    if (!target) continue;
    const at = critterAt(map, target);
    t.aim = Math.atan2(at.y - spot.y, at.x - spot.x);
    t.cool = Math.round(rule.reload[t.level] * HZ) - 1;
    t.fired = w.step;
    if (rule.speed === 0) {
      shoo(w, target, rule.dmg[t.level]);
      ev.push({ t: "zap", spot: t.spot, x: at.x, y: at.y });
    } else {
      w.shots.push({ id: w.nextId++, kind: t.kind, x: spot.x, y: spot.y, target: target.id, tx: at.x, ty: at.y, speed: rule.speed, dmg: rule.dmg[t.level], area: rule.area[t.level] });
      ev.push({ t: "shot", spot: t.spot, kind: t.kind });
    }
  }

  // shots fly, and land
  const flying = [];
  for (const s of w.shots) {
    const target = w.critters.find((c) => c.id === s.target);
    if (target) {
      const at = critterAt(map, target);
      s.tx = at.x;
      s.ty = at.y;
    }
    const gap = Math.hypot(s.tx - s.x, s.ty - s.y), reach = s.speed * DT;
    if (gap > reach) {
      s.x += ((s.tx - s.x) / gap) * reach;
      s.y += ((s.ty - s.y) / gap) * reach;
      flying.push(s);
      continue;
    }
    s.x = s.tx;
    s.y = s.ty;
    if (s.area > 0) {
      for (const c of w.critters) {
        if (CRITTERS[c.kind].flies) continue;
        const p = critterAt(map, c);
        if (Math.hypot(p.x - s.x, p.y - s.y) <= s.area + CRITTERS[c.kind].size * 0.5) shoo(w, c, s.dmg);
      }
    } else if (target) shoo(w, target, s.dmg);
    ev.push({ t: "hit", kind: s.kind, x: s.x, y: s.y, area: s.area });
  }
  w.shots = flying;

  // shooed critters go poof, and leave coins behind
  const staying: Critter[] = [];
  for (const c of w.critters) {
    if (c.hp > 0) { staying.push(c); continue; }
    const rule = CRITTERS[c.kind];
    w.coins += rule.coins;
    const p = critterAt(map, c);
    ev.push({ t: "poof", kind: c.kind, x: p.x, y: p.y, coins: rule.coins });
  }
  w.critters = staying;

  // everyone walks on. whoever gets home takes a snack
  const walking: Critter[] = [];
  for (const c of w.critters) {
    const rule = CRITTERS[c.kind];
    const slowed = c.slowUntil > w.step ? c.slowBy : 1;
    c.d += rule.speed * slowed * DT;
    if (c.d < tracksOf(map)[c.path].length) { walking.push(c); continue; }
    w.snacks = Math.max(0, w.snacks - rule.takes);
    const home = homeOf(map);
    ev.push({ t: "snack", x: home.x, y: home.y, left: w.snacks });
  }
  w.critters = walking;

  w.step++;
  if (w.snacks <= 0) {
    w.phase = "lost";
    w.shots = [];
    ev.push({ t: "lost" });
    return ev;
  }
  if (w.phase === "wave" && !w.pending.length && !w.critters.length) {
    if (w.wave >= map.waves.length) {
      w.phase = "won";
      w.shots = [];
      ev.push({ t: "won", stars: stars(w, map) });
    } else {
      const bonus = waveBonus(w.wave);
      w.coins += bonus;
      w.phase = "ready";
      ev.push({ t: "cleared", n: w.wave, bonus, lost: w.waveSnacks - w.snacks });
    }
  }
  return ev;
}

/** a short fingerprint of everything that matters, to tell two games apart */
export function fingerprint(w: World): string {
  const s = JSON.stringify(w);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h.toString(16).padStart(8, "0");
}
