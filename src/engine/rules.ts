import type { CritterKind, TowerKind } from "./types.ts";

/** the simulation runs this many steps a second, whatever the screen does */
export const HZ = 30;
export const DT = 1 / HZ;
/** the board is this many tiles on a side */
export const BOARD = 12;
export const MAX_LEVEL = 3;
/** selling gives back this much of every coin put in */
export const REFUND = 0.75;
export const PATH_HALF = 0.42;
export const SPOT_RADIUS = 0.4;
/** build spots are at least this far apart, so on a phone each one still owns a 44px finger */
export const SPOT_SPACING = 1.45;

export interface TowerRule {
  cost: number;
  /** the price of each next level, from level 0 */
  up: [number, number, number];
  range: number[];
  /** seconds between goes */
  reload: number[];
  dmg: number[];
  /** pop: the size of the burst. 0 for one critter at a time */
  area: number[];
  /** slow: what speed is left for a critter in range, and for how long */
  slowBy: number[];
  slowFor: number;
  /** shots fly this fast, tiles a second. 0 is at once */
  speed: number;
  /** reaches critters that fly */
  air: boolean;
}

export const TOWERS: Record<TowerKind, TowerRule> = {
  // steady, one critter at a time, up in the air too
  splash: { cost: 50, up: [40, 60, 90], range: [2.3, 2.5, 2.7, 2.9], reload: [0.8, 0.7, 0.6, 0.5], dmg: [4.5, 7, 10, 14], area: [0, 0, 0, 0], slowBy: [1, 1, 1, 1], slowFor: 0, speed: 9, air: true },
  // everything near it goes slow, flyers too, and gets a little shooing while it does
  slow: { cost: 50, up: [40, 60, 85], range: [1.9, 2.1, 2.3, 2.5], reload: [0.5, 0.5, 0.5, 0.5], dmg: [0.8, 1.2, 1.7, 2.3], area: [0, 0, 0, 0], slowBy: [0.55, 0.47, 0.4, 0.33], slowFor: 1, speed: 0, air: true },
  // a burst that shoos a whole bunch on the ground
  pop: { cost: 65, up: [50, 75, 105], range: [2.2, 2.4, 2.6, 2.8], reload: [1.5, 1.4, 1.3, 1.2], dmg: [9, 13, 18, 25], area: [1.0, 1.15, 1.3, 1.45], slowBy: [1, 1, 1, 1], slowFor: 0, speed: 6, air: false },
  // the longest reach, quick little goes, air too
  zap: { cost: 65, up: [50, 75, 100], range: [3.2, 3.5, 3.8, 4.1], reload: [0.22, 0.2, 0.18, 0.16], dmg: [1.2, 1.7, 2.4, 3.2], area: [0, 0, 0, 0], slowBy: [1, 1, 1, 1], slowFor: 0, speed: 0, air: true },
};

export interface CritterRule {
  hp: number;
  /** tiles a second */
  speed: number;
  coins: number;
  /** snacks it takes if it gets home */
  takes: number;
  flies: boolean;
  /** how big it is, in tiles, for the view and for a burst to catch it */
  size: number;
}

export const CRITTERS: Record<CritterKind, CritterRule> = {
  normal: { hp: 12, speed: 1.0, coins: 4, takes: 1, flies: false, size: 0.32 },
  quick: { hp: 7, speed: 1.8, coins: 4, takes: 1, flies: false, size: 0.28 },
  tough: { hp: 36, speed: 0.65, coins: 8, takes: 1, flies: false, size: 0.4 },
  flyer: { hp: 10, speed: 1.25, coins: 5, takes: 1, flies: true, size: 0.3 },
  boss: { hp: 140, speed: 0.45, coins: 60, takes: 3, flies: false, size: 0.62 },
};

/** each wave takes a little more shooing than the last, by the map's own ramp */
export const waveToughness = (wave: number, ramp: number) => 1 + ramp * wave;
/** coins for clearing a wave */
export const waveBonus = (wave: number) => 15 + 2 * wave;
/** the pause between one group of a wave and the next, seconds */
export const GROUP_PAUSE = 1.2;

/** stars for a cleared map, from the snacks still there */
export function starsFor(left: number, start: number): number {
  if (left <= 0) return 0;
  if (left >= start * 0.8) return 3;
  if (left >= start * 0.4) return 2;
  return 1;
}
