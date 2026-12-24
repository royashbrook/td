// space: little blob aliens and comets drift toward the moon base, and bubble cannons, tractor
// beams, star sprinklers and twinkle beepers kindly send them back out among the stars.
import { circle, curve, ellipse, face, line, poly, rect, star } from "./shapes.ts";
import type { Skin, Sprite } from "./types.ts";

const INK = "#1d2340";
const CHEEK = "#ff9ed8";
const GOLD = "#ffe066";

function blob(body: string, shade: string, light: string, eyes = 0.85): Sprite {
  return {
    layers: [
      { d: rect(-2, -34, 4, 18, 2), fill: shade, move: "sway", pivot: [0, -16] },
      { d: circle(0, -36, 6), fill: GOLD, move: "sway", pivot: [0, -16] },
      { d: ellipse(-14, 30, 9, 6) + ellipse(14, 30, 9, 6), fill: shade },
      { d: "M-26 22C-30 -6 -18 -22 0 -22C18 -22 30 -6 26 22C18 30 -18 30 -26 22Z", fill: body },
      { d: ellipse(-10, -10, 8, 5), fill: light, alpha: 0.8 },
      ...face(2, 4, eyes, INK, CHEEK),
    ],
  };
}

export const space: Skin = {
  id: "space",
  label: "space",
  theme: "space",
  names: {
    towers: { splash: "bubble cannon", slow: "tractor beam", pop: "star sprinkler", zap: "twinkle beeper" },
    critters: { normal: "blob", quick: "zippy blob", tough: "big blob", flyer: "comet", boss: "giant blob" },
    home: "moon base",
    snacks: "star snacks",
    snack: "star snack",
  },
  ground: {
    base: "#232a5c",
    speckles: ["#ffffff", "#ffe066", "#9fb4ff", "#ffb3e6"],
    speckleCount: 170,
    decorCount: 12,
    decor: [
      { layers: [{ d: circle(0, 0, 16), fill: "#ff9e7a" }, { d: ellipse(0, 0, 30, 8), stroke: "#ffd6a8", width: 4 }, { d: circle(-5, -5, 5), fill: "#ffc2a8" }] },
      { layers: [{ d: circle(0, 0, 18), fill: "#2f3772" }, { d: circle(3, 3, 12), fill: "#1b2150" }] },
      { layers: [{ d: star(0, 0, 18, 6, 4), fill: "#ffffff" }] },
      { layers: [{ d: circle(0, 0, 14), fill: "#9fe3c6" }, { d: circle(-4, -3, 4) + circle(5, 4, 3), fill: "#7cc8a8" }] },
      { layers: [{ d: star(0, 0, 14, 5, 5), fill: GOLD }] },
    ],
  },
  road: { edge: "#6f84e8", fill: "#3b4794", dots: "#8fa4ff" },
  spot: { fill: "#323d86", edge: "#9fb4ff", mark: GOLD },
  towers: {
    splash: {
      layers: [
        { d: rect(-26, 4, 52, 28, 12), fill: "#7d8bd6" },
        { d: rect(-26, 14, 52, 5), fill: GOLD, from: 1 },
        ...face(0, 20, 0.55, INK, CHEEK),
        { d: rect(-2, -26, 36, 16, 8), fill: "#5b6bc4", move: "aim", pivot: [0, -18] },
        { d: circle(34, -18, 7), stroke: "#bff3ff", width: 3, move: "aim", pivot: [0, -18] },
        { d: circle(0, -18, 18), fill: "#b8c4ff" },
        { d: circle(-6, -24, 6), fill: "#e6ebff" },
        { d: poly(-30, 30, -38, 36, -24, 34) + poly(30, 30, 38, 36, 24, 34), fill: "#ff8fd1", from: 2 },
        { d: star(0, -18, 8, 3.5), fill: GOLD, from: 3 },
      ],
    },
    slow: {
      layers: [
        { d: rect(-7, -6, 14, 38, 5), fill: "#9aa3c7" },
        { d: rect(-20, 26, 40, 8, 4), fill: "#7d8bd6" },
        { d: poly(-12, -16, 12, -16, 26, -48, -26, -48), fill: "#9ff7d6", alpha: 0.35, move: "pulse", pivot: [0, -16] },
        { d: ellipse(0, -14, 28, 10), fill: "#c9d2ff", move: "sway", pivot: [0, -14] },
        { d: ellipse(0, -16, 20, 5), fill: "#e6ebff", move: "sway", pivot: [0, -14] },
        { d: circle(0, -20, 6), fill: "#ff8fd1" },
        ...face(0, 12, 0.5, INK, CHEEK),
        { d: rect(-20, 26, 40, 3), fill: GOLD, from: 1 },
        { d: circle(-22, -16, 4) + circle(22, -16, 4), fill: GOLD, from: 2 },
        { d: star(0, -32, 7, 3), fill: "#ffffff", from: 3 },
      ],
    },
    pop: {
      layers: [
        { d: poly(-14, 18, -28, 34, -12, 30) + poly(14, 18, 28, 34, 12, 30), fill: "#ff6f91" },
        { d: rect(-15, -28, 30, 58, 15), fill: "#ffa86b" },
        { d: circle(0, -8, 9), fill: "#bff3ff" },
        { d: circle(-3, -11, 3), fill: "#ffffff" },
        ...face(0, 14, 0.5, INK, CHEEK),
        { d: rect(-15, 0, 30, 4), fill: GOLD, from: 1 },
        { d: poly(-15, -16, -24, -6, -15, -4) + poly(15, -16, 24, -6, 15, -4), fill: "#ff6f91", from: 2 },
        { d: star(0, -36, 13, 5.5), fill: GOLD, move: "spin", pivot: [0, -36] },
        { d: star(0, -36, 6, 2.5), fill: "#ffffff", move: "spin", pivot: [0, -36], from: 3 },
      ],
    },
    zap: {
      layers: [
        { d: circle(0, 20, 20), fill: "#6a76c9" },
        ...face(0, 20, 0.55, INK, CHEEK),
        { d: rect(-3, -28, 6, 34, 3), fill: "#c9d2ff" },
        { d: circle(0, -32, 16), stroke: "#ffe066", width: 2.5, alpha: 0.6, move: "pulse", pivot: [0, -32] },
        { d: circle(0, -32, 9), fill: GOLD, move: "pulse", pivot: [0, -32] },
        { d: rect(-20, 34, 40, 4, 2), fill: GOLD, from: 1 },
        { d: line(-8, -8, -20, -18) + line(8, -8, 20, -18), stroke: "#c9d2ff", width: 3, from: 2 },
        { d: circle(-20, -18, 4) + circle(20, -18, 4), fill: "#ff8fd1", from: 2 },
        { d: star(0, -32, 5, 2), fill: "#ffffff", from: 3 },
      ],
    },
  },
  shots: {
    splash: { layers: [{ d: circle(0, 0, 22), fill: "#bff3ff", alpha: 0.55 }, { d: circle(0, 0, 22), stroke: "#e6fbff", width: 4 }, { d: circle(-8, -8, 6), fill: "#ffffff" }] },
    pop: { layers: [{ d: star(0, 0, 26, 11), fill: GOLD }, { d: star(0, 0, 11, 5), fill: "#ffffff" }] },
  },
  critters: {
    normal: blob("#7be08a", "#4fb86a", "#c8f7cf"),
    quick: blob("#6fd3ff", "#3fa6d8", "#d0f2ff", 0.75),
    tough: {
      layers: [
        ...blob("#b48cff", "#8a62d9", "#e0d0ff").layers,
        { d: circle(-16, 16, 4) + circle(16, 18, 3) + circle(8, 22, 2.5), fill: "#9a70ee" },
      ],
    },
    flyer: {
      layers: [
        { d: poly(-6, -16, -48, -6, -44, 4, -6, 16), fill: "#ffb05e", alpha: 0.75, move: "sway", pivot: [-6, 0] },
        { d: poly(-6, -10, -38, -2, -36, 4, -6, 10), fill: "#ffe08a", alpha: 0.9, move: "sway", pivot: [-6, 0] },
        { d: circle(8, 0, 19), fill: "#fff0b8" },
        { d: circle(2, -6, 5), fill: "#ffffff" },
        ...face(10, 0, 0.7, INK, CHEEK),
      ],
    },
    boss: {
      layers: [
        ...blob("#ff9ed8", "#e06ab0", "#ffd6ef", 0.95).layers,
        { d: poly(-16, -20, -18, -36, -8, -28, 0, -40, 8, -28, 18, -36, 16, -20), fill: GOLD },
        { d: circle(0, -30, 3), fill: "#ff6f91" },
      ],
    },
  },
  home: {
    layers: [
      { d: ellipse(0, 22, 48, 20), fill: "#a3a9c4" },
      { d: circle(-26, 24, 6) + circle(22, 30, 5) + circle(30, 16, 4), fill: "#8a90ad" },
      { d: "M-30 18A30 30 0 0 1 30 18Z", fill: "#bff3ff", alpha: 0.9 },
      { d: "M-30 18A30 30 0 0 1 30 18", stroke: "#e6fbff", width: 3 },
      { d: rect(-16, 2, 10, 10, 3) + rect(6, 2, 10, 10, 3), fill: "#ffe066" },
      { d: rect(-4, -10, 8, 10, 3), fill: "#ff8fd1" },
      { d: rect(-1.5, -34, 3, 22), fill: "#c9d2ff" },
      { d: circle(0, -36, 5), fill: "#ff6f91", move: "pulse", pivot: [0, -36] },
      { d: curve(-24, -4, -12, -14, 0, -12), stroke: "#ffffff", width: 3, alpha: 0.7 },
    ],
  },
  effects: {
    sparkles: ["#ffe066", "#ffffff", "#9ff7d6", "#ffb3e6"],
    zap: "#ffe066",
    pulse: "#9ff7d6",
    burst: "#fff3b0",
    range: "#ffffff",
    coin: "#ffe066",
    coinEdge: "#d9a520",
    ink: "#0d1030",
    meter: "#9ff7d6",
    meterBack: "#0d1030",
  },
};
