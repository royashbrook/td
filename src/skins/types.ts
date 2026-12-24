import type { CritterKind, TowerKind } from "../engine/types.ts";

/**
 * one painted piece of a sprite: svg path data in a 100 by 100 box with 0,0 in the middle and y
 * going down. a skin is only data like this; the view knows how to paint it.
 */
export interface Layer {
  d: string;
  fill?: string;
  stroke?: string;
  /** stroke width, in box units */
  width?: number;
  /**
   * how it moves: aim turns toward what the tower is shooing, spin turns slowly, sway rocks,
   * bob bounces with each step, flap beats like a wing, pulse breathes
   */
  move?: "aim" | "spin" | "sway" | "bob" | "flap" | "pulse";
  /** what it turns or grows around, box units. the middle by default */
  pivot?: [number, number];
  /** a tower piece shown only from this level up */
  from?: number;
  alpha?: number;
}

export interface Sprite { layers: Layer[] }

export interface Names {
  towers: Record<TowerKind, string>;
  critters: Record<CritterKind, string>;
  home: string;
  /** what the critters are after, said as "snacks" in every skin's own words */
  snacks: string;
  /** one of them */
  snack: string;
}

export interface Skin {
  id: string;
  label: string;
  /** the shell theme this skin wears: a [data-theme] block in app.css */
  theme: string;
  names: Names;
  ground: { base: string; speckles: string[]; speckleCount: number; decor: Sprite[]; decorCount: number };
  road: { edge: string; fill: string; dots: string };
  spot: { fill: string; edge: string; mark: string };
  towers: Record<TowerKind, Sprite>;
  /** what splash and pop throw */
  shots: { splash: Sprite; pop: Sprite };
  critters: Record<CritterKind, Sprite>;
  home: Sprite;
  effects: {
    sparkles: string[];
    zap: string;
    pulse: string;
    burst: string;
    range: string;
    coin: string;
    coinEdge: string;
    ink: string;
    /** the little meter over a critter that is partly shooed */
    meter: string;
    meterBack: string;
  };
}
