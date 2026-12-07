// a simple player for the verifier and the tests: it builds on the best spots it can afford in a
// fixed order of towers, upgrades when every spot is taken, and starts each wave once the last is
// cleared. it plays through the same calls the screen makes, nothing else.
import { coverage } from "../src/engine/path.ts";
import { roll } from "../src/engine/rng.ts";
import { TOWERS } from "../src/engine/rules.ts";
import { build, canStartWave, createWorld, ended, startWave, step, towerAt, tracksOf, upgrade, upgradeCost } from "../src/engine/sim.ts";
import { TOWER_KINDS, type MapDef, type TowerKind, type World } from "../src/engine/types.ts";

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

export interface KidPlan {
  seed: number;
  /** builds only this tower, as a kid who loves one of them might */
  only?: TowerKind;
  /** never upgrades */
  noUpgrades?: boolean;
}

/**
 * a young player: about once a second she looks at her coins and, now and then, does something with
 * them: a tower she can pay for on any free spot, or an upgrade on any tower. no plan, no favourite
 * spot. she starts each wave when the button lets her. her own dice, so the game is the same game
 */
export function kid(map: MapDef, plan: KidPlan) {
  const w = createWorld(map, plan.seed);
  let dice = Math.imul(plan.seed + 1, 2654435761) >>> 0;
  const rand = () => {
    const [v, next] = roll(dice);
    dice = next;
    return v;
  };
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)];
  const kinds = plan.only ? [plan.only] : [...TOWER_KINDS];
  while (!ended(w) && w.step < 30 * 60 * 30) {
    if (w.step % 30 === 0)
      for (let i = 0; i < 12 && rand() > 0.2; i++) {
        const free = map.spots.map((_, s) => s).filter((s) => !towerAt(w, s));
        const builds = kinds.filter((k) => w.coins >= TOWERS[k].cost);
        const ups = plan.noUpgrades ? [] : w.towers.filter((t) => upgradeCost(t) !== null && w.coins >= upgradeCost(t)!);
        const canBuild = free.length > 0 && builds.length > 0;
        if (!canBuild && !ups.length) break;
        if (canBuild && (!ups.length || rand() < 0.7)) build(w, map, pick(free), pick(builds));
        else upgrade(w, pick(ups).spot);
      }
    if (canStartWave(w, map)) startWave(w, map);
    step(w, map);
  }
  return { world: w, phase: w.phase, snacks: w.snacks };
}
