// the engine's words. it knows towers, critters, paths and coins, and never what any of them look
// like: the skin is the view's business.

export type TowerKind = "splash" | "slow" | "pop" | "zap";
export type CritterKind = "normal" | "quick" | "tough" | "flyer" | "boss";
export const TOWER_KINDS: readonly TowerKind[] = ["splash", "slow", "pop", "zap"];
export const CRITTER_KINDS: readonly CritterKind[] = ["normal", "quick", "tough", "flyer", "boss"];

export interface Pt { x: number; y: number }

/** one run of the same critter in a wave, `gap` seconds apart */
export interface Group { kind: CritterKind; count: number; gap: number }
export type Wave = Group[];

export interface MapDef {
  id: string;
  /** walks from outside the board to home. every path ends at the same home */
  paths: Pt[][];
  spots: Pt[];
  waves: Wave[];
  coins: number;
  snacks: number;
  /** how much more shooing each wave takes than the one before, as a share of the first */
  ramp: number;
}

export interface Critter {
  id: number;
  kind: CritterKind;
  path: number;
  /** how far along its path, in tiles */
  d: number;
  /** a little to one side of the middle of the path, so a crowd does not walk in one line */
  off: number;
  hp: number;
  max: number;
  /** slowed while the step count is under this, to `slowBy` of its speed */
  slowUntil: number;
  slowBy: number;
}

export interface Tower {
  spot: number;
  kind: TowerKind;
  /** 0 as built, up to 3 */
  level: number;
  /** every coin put into it, for selling */
  spent: number;
  /** steps until it can go again */
  cool: number;
  /** which way it last looked, radians */
  aim: number;
  /** the step it last went, for a little bounce */
  fired: number;
}

export interface Shot {
  id: number;
  kind: TowerKind;
  x: number;
  y: number;
  target: number;
  tx: number;
  ty: number;
  speed: number;
  dmg: number;
  area: number;
}

export interface Spawn { at: number; kind: CritterKind; path: number; hp: number }

export type Phase = "ready" | "wave" | "won" | "lost";

export interface World {
  v: 1;
  map: string;
  /** the map layout this game was started on, see layoutOf */
  layout: string;
  seed: number;
  rng: number;
  step: number;
  phase: Phase;
  coins: number;
  snacks: number;
  /** waves started so far */
  wave: number;
  /** the snacks there were when this wave began, so its end can say what the wave took */
  waveSnacks: number;
  pending: Spawn[];
  critters: Critter[];
  towers: Tower[];
  shots: Shot[];
  nextId: number;
}

/** what happened in one step, for the view's sparkles and sounds. never stored */
export type Ev =
  | { t: "spawn"; id: number; kind: CritterKind }
  | { t: "shot"; spot: number; kind: TowerKind }
  | { t: "zap"; spot: number; x: number; y: number }
  | { t: "pulse"; spot: number; r: number }
  | { t: "hit"; kind: TowerKind; x: number; y: number; area: number }
  | { t: "poof"; kind: CritterKind; x: number; y: number; coins: number }
  | { t: "snack"; x: number; y: number; left: number }
  | { t: "wave"; n: number }
  | { t: "cleared"; n: number; bonus: number; lost: number }
  | { t: "won"; stars: number }
  | { t: "lost" };
