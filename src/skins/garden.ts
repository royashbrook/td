// the garden: bunnies, snails and crows come for the veggie patch, and sprinklers, lavender,
// scarecrows and a beehive kindly send them home.
import { circle, curve, drop, ellipse, face, line, petals, poly, rect, star } from "./shapes.ts";
import type { Skin, Sprite } from "./types.ts";

const INK = "#3a2f3f";
const CHEEK = "#ffa3bd";
const GOLD = "#ffd166";

function bunny(fur: string, inner: string, belly: string): Sprite {
  return {
    layers: [
      { d: circle(-24, 12, 9), fill: "#ffffff" },
      { d: ellipse(0, 12, 26, 21), fill: fur },
      { d: ellipse(4, 18, 14, 11), fill: belly },
      { d: ellipse(-2, -30, 7, 17) + ellipse(14, -32, 7, 17), fill: fur, move: "sway", pivot: [8, -16] },
      { d: ellipse(-2, -30, 3.4, 12) + ellipse(14, -32, 3.4, 12), fill: inner, move: "sway", pivot: [8, -16] },
      { d: circle(8, -8, 19), fill: fur },
      { d: ellipse(22, -2, 4, 3), fill: inner },
      ...face(10, -9, 0.78, INK, CHEEK, 0.85),
      { d: ellipse(-10, 32, 9, 5) + ellipse(14, 32, 9, 5), fill: belly },
    ],
  };
}

export const garden: Skin = {
  id: "garden",
  label: "garden",
  theme: "garden",
  names: {
    towers: { splash: "sprinkler", slow: "lavender", pop: "scarecrow", zap: "beehive" },
    critters: { normal: "bunny", quick: "little bunny", tough: "snail", flyer: "crow", boss: "big bunny" },
    home: "veggie patch",
    snacks: "veggies",
    snack: "veggie",
  },
  ground: {
    base: "#9fd67a",
    speckles: ["#b4e391", "#8cc767", "#c6eaa4"],
    speckleCount: 140,
    decorCount: 16,
    decor: [
      { layers: [{ d: petals(0, 0, 14, 9, 5, 1.2), fill: "#ff9ec4" }, { d: circle(0, 0, 8), fill: GOLD }] },
      { layers: [{ d: petals(0, 0, 14, 9, 5, 1.2), fill: "#ffffff" }, { d: circle(0, 0, 8), fill: "#ffcf33" }] },
      { layers: [{ d: poly(-20, 20, -12, -18, -4, 20) + poly(-6, 20, 2, -26, 10, 20) + poly(8, 20, 18, -14, 22, 20), fill: "#6fbf4f" }] },
      { layers: [{ d: rect(-6, 0, 12, 22, 5), fill: "#fff3e0" }, { d: ellipse(0, 0, 22, 14), fill: "#ef6f6c" }, { d: circle(-8, -4, 3.5) + circle(6, -7, 3) + circle(10, 2, 2.6), fill: "#ffffff" }] },
      { layers: [{ d: ellipse(0, 6, 22, 14), fill: "#b9b4ad" }, { d: ellipse(-4, 2, 12, 6), fill: "#d6d1ca" }] },
    ],
  },
  road: { edge: "#c99b68", fill: "#ecd2a4", dots: "#d9b98a" },
  spot: { fill: "#c2e6a3", edge: "#6aa84f", mark: "#4f8f3a" },
  towers: {
    splash: {
      layers: [
        { d: rect(-24, 0, 48, 32, 9), fill: "#e07b4f" },
        { d: rect(-28, -5, 56, 11, 5), fill: "#f0956b" },
        { d: rect(-24, 14, 48, 6), fill: GOLD, from: 1 },
        { d: ellipse(-30, 18, 10, 5) + ellipse(30, 18, 10, 5), fill: "#6fbf4f", from: 2 },
        ...face(0, 17, 0.6, INK, CHEEK),
        { d: rect(-3, -30, 34, 13, 6.5), fill: "#3d8fc4", move: "aim", pivot: [0, -18] },
        { d: circle(0, -18, 17), fill: "#5db7e8" },
        { d: circle(-5, -23, 5), fill: "#bfe6fb" },
        { d: star(0, -18, 9, 4), fill: GOLD, from: 3 },
      ],
    },
    slow: {
      // a lavender bush: the sweet smell makes everything near it dawdle
      layers: [
        { d: ellipse(0, 24, 30, 12), fill: "#5f9e4a" },
        { d: ellipse(-14, 14, 15, 12) + ellipse(14, 14, 15, 12) + ellipse(0, 8, 17, 13), fill: "#6fb556" },
        { d: rect(-17, -28, 4, 40, 2) + rect(-2, -38, 4, 48, 2) + rect(13, -26, 4, 38, 2), fill: "#4f8f3a", move: "sway", pivot: [0, 10] },
        { d: ellipse(-15, -24, 6.5, 13) + ellipse(0, -34, 7, 15) + ellipse(15, -22, 6.5, 13), fill: "#9b7fd6", move: "sway", pivot: [0, 10] },
        { d: circle(-15, -30, 3) + circle(0, -42, 3.4) + circle(15, -28, 3) + circle(-13, -18, 2.6) + circle(2, -28, 2.6) + circle(17, -16, 2.6), fill: "#cdbaf5", move: "sway", pivot: [0, 10] },
        { d: rect(-26, 28, 52, 5, 2), fill: GOLD, from: 1 },
        { d: ellipse(-28, -4, 6, 11) + ellipse(28, -2, 6, 11), fill: "#b79be8", move: "sway", pivot: [0, 10], from: 2 },
        { d: star(0, -54, 7, 3), fill: "#ffffff", from: 3 },
      ],
    },
    pop: {
      layers: [
        { d: rect(-4, -14, 8, 50, 2), fill: "#9b6b3e" },
        { d: rect(-36, -6, 72, 8, 4), fill: "#9b6b3e", move: "sway", pivot: [0, -2] },
        { d: poly(-36, -8, -44, -2, -36, 4) + poly(36, -8, 44, -2, 36, 4), fill: "#f2c94c", move: "sway", pivot: [0, -2] },
        { d: rect(-18, -8, 36, 30, 8), fill: "#e2574c" },
        { d: rect(4, 4, 10, 10, 2), fill: "#4f8fd8", from: 1 },
        { d: rect(-14, 0, 8, 8, 2), fill: GOLD, from: 2 },
        { d: circle(0, -24, 14), fill: "#f6d7a7" },
        ...face(0, -24, 0.62, INK, CHEEK),
        { d: ellipse(0, -34, 25, 5), fill: "#b48a36" },
        { d: poly(-17, -35, 17, -35, 0, -54), fill: "#d6ae52" },
        { d: circle(10, -40, 5), fill: "#ff7fb0", from: 2 },
        { d: star(0, -50, 7, 3), fill: "#ffffff", from: 3 },
      ],
    },
    zap: {
      layers: [
        { d: rect(-22, 22, 44, 10, 3), fill: "#8a5a2b" },
        { d: ellipse(0, 14, 27, 10), fill: "#e0a92e" },
        { d: ellipse(0, 2, 25, 10), fill: "#f4c542" },
        { d: ellipse(0, -10, 21, 9), fill: "#e0a92e" },
        { d: ellipse(0, -20, 14, 7), fill: "#f4c542" },
        { d: ellipse(0, 12, 7, 5.5), fill: "#5a3a1a" },
        ...face(0, -2, 0.55, INK, CHEEK),
        { d: ellipse(32, -24, 8, 6), fill: "#ffd23f", move: "spin" },
        { d: rect(29, -30, 3, 12) + rect(34, -30, 3, 12), fill: "#3b2a1a", move: "spin" },
        { d: ellipse(30, -32, 6, 4), fill: "#ffffff", alpha: 0.85, move: "spin" },
        { d: ellipse(-32, 22, 8, 6), fill: "#ffd23f", move: "spin", from: 2 },
        { d: ellipse(-34, 14, 6, 4), fill: "#ffffff", alpha: 0.85, move: "spin", from: 2 },
        { d: rect(-26, 22, 52, 4), fill: GOLD, from: 1 },
        { d: star(0, -32, 8, 3.5), fill: "#ffffff", from: 3 },
      ],
    },
  },
  shots: {
    splash: { layers: [{ d: drop(0, 6, 22), fill: "#5db7e8" }, { d: circle(-6, 4, 7), fill: "#d4f0ff" }] },
    pop: { layers: [{ d: circle(-12, 4, 18) + circle(10, 0, 22) + circle(0, -14, 16), fill: "#fff6d6" }, { d: line(-10, -2, 10, 6) + line(-6, 10, 12, -8), stroke: "#e0b84a", width: 5 }] },
  },
  critters: {
    normal: bunny("#f1ede6", "#ffb3c7", "#ffffff"),
    quick: bunny("#c99c6d", "#ffb3c7", "#f1dcc4"),
    tough: {
      layers: [
        { d: rect(-34, 14, 70, 16, 8), fill: "#b6dc7c" },
        { d: rect(22, -18, 4, 22, 2) + rect(32, -18, 4, 22, 2), fill: "#b6dc7c" },
        { d: circle(24, -20, 5) + circle(34, -20, 5), fill: "#b6dc7c" },
        { d: circle(28, 4, 13), fill: "#b6dc7c" },
        ...face(29, 4, 0.6, INK, CHEEK),
        { d: circle(-6, -2, 25), fill: "#e98f63" },
        { d: curve(-6, -2, 12, -16, -6, -24) + curve(-6, -24, -26, -10, -12, 8) + curve(-12, 8, 6, 14, 14, -4), stroke: "#b8603a", width: 4.5 },
        { d: circle(-14, -14, 4), fill: "#ffc7a3" },
      ],
    },
    flyer: {
      layers: [
        { d: ellipse(-4, 2, 25, 18), fill: "#55648a" },
        { d: ellipse(2, 8, 14, 10), fill: "#8b9ac0" },
        { d: poly(-26, -2, -42, -8, -40, 6), fill: "#55648a" },
        { d: circle(16, -12, 14), fill: "#55648a" },
        { d: poly(28, -16, 42, -11, 28, -6), fill: "#ffb84d" },
        { d: circle(14, -14, 5) + circle(24, -14, 4), fill: "#ffffff" },
        { d: circle(15, -14, 3) + circle(25, -14, 2.4), fill: INK },
        { d: ellipse(-6, -14, 22, 9), fill: "#45537a", move: "flap", pivot: [-2, -8] },
        { d: line(-6, 18, -8, 28) + line(6, 18, 6, 28), stroke: "#ffb84d", width: 3.5 },
      ],
    },
    boss: {
      layers: [
        ...bunny("#f7e1ea", "#ff9ec4", "#ffffff").layers,
        { d: petals(-2, -24, 8, 5, 5, 1.1) + petals(14, -26, 8, 5, 5, 1.1), fill: "#ff7fb0" },
        { d: circle(-2, -24, 4) + circle(14, -26, 4), fill: GOLD },
        { d: petals(6, -36, 7, 4.5, 5, 1.1), fill: "#ffffff" },
        { d: circle(6, -36, 3.5), fill: GOLD },
      ],
    },
  },
  home: {
    layers: [
      { d: rect(-46, -30, 92, 66, 16), fill: "#8a5a3b" },
      { d: rect(-38, -16, 76, 6, 3) + rect(-38, 4, 76, 6, 3) + rect(-38, 22, 76, 6, 3), fill: "#6f4529" },
      { d: poly(-28, -14, -22, 8, -16, -14) + poly(-4, 4, 2, 26, 8, 4) + poly(18, -14, 24, 8, 30, -14), fill: "#ff8c3a" },
      { d: petals(-22, -18, 5, 3, 3, 1.6) + petals(2, 0, 5, 3, 3, 1.6) + petals(24, -18, 5, 3, 3, 1.6), fill: "#5fb548" },
      { d: circle(-24, 22, 9) + circle(26, 20, 10), fill: "#7cc95a" },
      { d: circle(-24, 22, 5) + circle(26, 20, 5.5), fill: "#a6e07f" },
      { d: circle(-2, -24, 7), fill: "#ef4f5f" },
      { d: rect(-3, -34, 2, 6), fill: "#4f9a3a" },
    ],
  },
  effects: {
    sparkles: ["#fff7b0", "#ffffff", "#ffc4dc", "#bff0ff"],
    zap: "#ffd23f",
    pulse: "#e3d6ff",
    burst: "#fff6d6",
    range: "#ffffff",
    coin: "#ffd23f",
    coinEdge: "#c7901a",
    ink: INK,
    meter: "#6fd36b",
    meterBack: "#ffffff",
  },
};
