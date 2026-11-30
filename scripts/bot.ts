// a simple player for the verifier and the tests: it builds on the best spots it can afford in a
// fixed order of towers, upgrades when every spot is taken, and starts each wave once the last is
// cleared. it plays through the same calls the screen makes, nothing else.
import { coverage } from "../src/engine/path.ts";
import { TOWERS } from "../src/engine/rules.ts";
import { build, canStartWave, createWorld, ended, startWave, step, towerAt, tracksOf, upgrade, upgradeCost } from "../src/engine/sim.ts";
import type { MapDef, TowerKind, World } from "../src/engine/types.ts";

export const ORDER: TowerKind[] = ["splash", "splash", "slow", "pop", "zap", "splash", "pop", "zap", "slow", "splash", "pop", "zap", "splash"];

export interface BotPlan {
  /** builds nothing and only starts waves */
  idle?: boolean;
  /** at most this many towers */
  towers?: number;
  /** never upgrades */
  noUpgrades?: boolean;
  seed?: number;
  /** stop after this many steps */
  limit?: number;
}

export function rankedSpots(map: MapDef): number[] {
  const tracks = tracksOf(map);
  return map.spots
    .map((s, i) => ({ i, score: coverage(tracks, s, 2.3) }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map((s) => s.i);
}

export function spend(w: World, map: MapDef, ranked: number[], plan: BotPlan) {
  for (let guard = 0; guard < 40; guard++) {
    const built = w.towers.length;
    const free = ranked.find((s) => !towerAt(w, s));
    const kind = ORDER[built % ORDER.length];
    if (free !== undefined && built < (plan.towers ?? Infinity)) {
      if (w.coins >= TOWERS[kind].cost) { build(w, map, free, kind); continue; }
      // saving up for the next tower beats a small upgrade while spots are open
      return;
    }
    if (plan.noUpgrades) return;
    const next = [...w.towers]
      .filter((t) => upgradeCost(t) !== null)
      .sort((a, b) => a.level - b.level || ranked.indexOf(a.spot) - ranked.indexOf(b.spot))[0];
    if (!next || w.coins < upgradeCost(next)!) return;
    upgrade(w, next.spot);
  }
}

export const play = (map: MapDef, plan: BotPlan = {}) => resume(createWorld(map, plan.seed ?? 1), map, plan);

/** the bot decides from the world alone, so a world loaded part way through plays on the same */
export function resume(w: World, map: MapDef, plan: BotPlan = {}) {
  const ranked = rankedSpots(map);
  const limit = plan.limit ?? 30 * 60 * 30;
  /** snacks taken in each wave */
  const taken: number[] = map.waves.map(() => 0);
  while (!ended(w) && w.step < limit) {
    if (!plan.idle && w.step % 15 === 0) spend(w, map, ranked, plan);
    if (w.phase === "ready" && canStartWave(w, map)) startWave(w, map);
    const before = w.snacks;
    step(w, map);
    taken[Math.max(0, w.wave - 1)] += before - w.snacks;
  }
  return { world: w, phase: w.phase, snacks: w.snacks, steps: w.step, towers: w.towers.length, taken };
}
