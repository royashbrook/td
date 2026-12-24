// sweets: ants and jelly beans march on the picnic, and sprinkle shooters, syrup fountains,
// whipped-cream cannons and lollipops kindly send them off somewhere else.
import { circle, curve, drop, ellipse, face, line, poly, rect, spiral, star } from "./shapes.ts";
import type { Skin, Sprite } from "./types.ts";

const INK = "#3a1f2e";
const CHEEK = "#ff8fb8";
const GOLD = "#ffd166";

function ant(body: string, legs: string, wings = false): Sprite {
  return {
    layers: [
      ...(wings ? [{ d: ellipse(-10, -18, 18, 9) + ellipse(4, -20, 16, 8), fill: "#ffffff", alpha: 0.8, move: "flap" as const, pivot: [-2, -10] as [number, number] }] : []),
      { d: line(-12, 12, -20, 30) + line(-2, 12, -2, 30) + line(8, 12, 16, 30), stroke: legs, width: 4, move: "sway", pivot: [-2, 12] },
      { d: circle(-20, 8, 13), fill: body },
      { d: circle(-2, 8, 9), fill: body },
      { d: curve(18, -12, 20, -28, 30, -30) + curve(24, -10, 32, -24, 40, -22), stroke: legs, width: 3 },
      { d: circle(30, -30, 3.5) + circle(40, -22, 3.5), fill: legs },
      { d: circle(18, 0, 15), fill: body },
      { d: circle(-24, 2, 4), fill: "#ffffff", alpha: 0.5 },
      ...face(20, 0, 0.62, INK, CHEEK),
    ],
  };
}

function bean(body: string, shine: string, s = 1): Sprite {
  return {
    layers: [
      { d: "M-26 4C-28 -14 -8 -20 4 -12C14 -6 24 -16 28 0C32 18 12 24 0 22C-14 22 -24 18 -26 4Z".replace(/-?\d+/g, (n) => String(Number(n) * s)), fill: body },
      { d: ellipse(-12 * s, -6 * s, 9 * s, 4 * s), fill: shine, alpha: 0.8 },
      ...face(4 * s, 4 * s, 0.7 * s, INK, CHEEK),
    ],
  };
}

export const sweets: Skin = {
  id: "sweets",
  label: "sweets",
  theme: "sweets",
  names: {
    towers: { splash: "sprinkle shooter", slow: "syrup fountain", pop: "cream cannon", zap: "lollipop" },
    critters: { normal: "ant", quick: "jelly bean", tough: "big jelly bean", flyer: "flying ant", boss: "queen ant" },
    home: "picnic",
    snacks: "treats",
    snack: "treat",
  },
  ground: {
    base: "#ffe3ee",
    speckles: ["#ff8fb8", "#7fd1c1", "#ffd166", "#b48cff", "#8fc8ff"],
    speckleCount: 150,
    decorCount: 14,
    decor: [
      { layers: [{ d: poly(-30, -10, -14, 0, -30, 10) + poly(30, -10, 14, 0, 30, 10), fill: "#ff8fb8" }, { d: circle(0, 0, 15), fill: "#ff6fa8" }, { d: curve(-8, -8, 0, 0, 8, 8), stroke: "#ffffff", width: 3 }] },
      { layers: [{ d: "M-18 14A18 18 0 0 1 18 14Z", fill: "#7fd1c1" }, { d: circle(-6, 2, 2) + circle(4, -2, 2) + circle(8, 6, 2), fill: "#ffffff" }] },
      { layers: [{ d: "M-18 14A18 18 0 0 1 18 14Z", fill: "#b48cff" }, { d: circle(-6, 2, 2) + circle(4, -2, 2), fill: "#ffffff" }] },
      { layers: [{ d: rect(-2, -2, 4, 26, 2), fill: "#ffffff" }, { d: circle(0, -8, 14), fill: "#ffd166" }, { d: spiral(0, -8, 12, 2), stroke: "#ff8fb8", width: 3 }] },
      { layers: [{ d: star(0, 0, 10, 4, 6), fill: "#ffffff" }] },
    ],
  },
  road: { edge: "#7a4a35", fill: "#a8704f", dots: "#ffd7e6" },
  spot: { fill: "#fff7fb", edge: "#ff9ec4", mark: "#ff6fa8" },
  towers: {
    splash: {
      layers: [
        { d: poly(-22, 2, 22, 2, 16, 32, -16, 32), fill: "#7fd1c1" },
        { d: line(-10, 4, -8, 30) + line(0, 4, 0, 30) + line(10, 4, 8, 30), stroke: "#5fb8a7", width: 3 },
        { d: rect(-4, -26, 34, 12, 6), fill: "#ff6fa8", move: "aim", pivot: [0, -14] },
        { d: circle(0, -12, 20), fill: "#ffb3d1" },
        { d: rect(-10, -20, 6, 3, 1.5) + rect(4, -24, 6, 3, 1.5) + rect(8, -10, 6, 3, 1.5) + rect(-14, -8, 6, 3, 1.5), fill: "#7fd1c1" },
        { d: rect(-4, -14, 6, 3, 1.5) + rect(-12, -14, 3, 6, 1.5), fill: GOLD },
        ...face(0, 16, 0.55, INK, CHEEK),
        { d: poly(-22, 2, 22, 2, 20, 8, -20, 8), fill: GOLD, from: 1 },
        { d: circle(-24, -4, 5) + circle(24, -4, 5), fill: "#ffffff", from: 2 },
        { d: circle(0, -34, 7), fill: "#e2384d", from: 3 },
        { d: curve(0, -40, 2, -46, 8, -48), stroke: "#4f9a3a", width: 2.5, from: 3 },
      ],
    },
    slow: {
      layers: [
        { d: ellipse(0, 28, 30, 8), fill: "#d98a3f", alpha: 0.6 },
        { d: rect(-17, -18, 34, 46, 12), fill: "#d58a44" },
        { d: rect(-17, -2, 34, 16, 4), fill: "#ffe3a3" },
        { d: rect(-8, -30, 16, 14, 4), fill: "#ff6fa8" },
        ...face(0, 5, 0.55, INK, CHEEK),
        { d: drop(-14, -8, 6), fill: "#e8a05a", move: "pulse", pivot: [-14, -8] },
        { d: rect(-17, 18, 34, 4), fill: GOLD, from: 1 },
        { d: circle(-10, -24, 3) + circle(10, -24, 3), fill: "#ffffff", from: 2 },
        { d: star(0, -38, 7, 3), fill: GOLD, from: 3 },
      ],
    },
    pop: {
      layers: [
        { d: rect(-17, -10, 34, 42, 9), fill: "#eef4ff" },
        { d: rect(-17, 4, 34, 7), fill: "#ff8fb8" },
        ...face(0, 20, 0.55, INK, CHEEK),
        { d: poly(-6, -10, 6, -10, 10, -26, 4, -22, 0, -30, -4, -22, -10, -26), fill: "#c9d2e6", move: "sway", pivot: [0, -10] },
        { d: circle(-6, -32, 7) + circle(6, -32, 7) + circle(0, -40, 7), fill: "#ffffff", move: "sway", pivot: [0, -10] },
        { d: rect(-17, -6, 34, 4), fill: GOLD, from: 1 },
        { d: circle(0, -46, 4), fill: "#e2384d", from: 2 },
        { d: star(-22, -16, 6, 2.5) + star(22, -16, 6, 2.5), fill: GOLD, from: 3 },
      ],
    },
    zap: {
      layers: [
        { d: rect(-3.5, -12, 7, 46, 3.5), fill: "#ffffff" },
        { d: circle(0, -20, 23), fill: "#ff6fa8" },
        { d: spiral(0, -20, 21, 2.4), stroke: "#ffffff", width: 4.5, move: "spin", pivot: [0, -20] },
        { d: ellipse(-8, -30, 6, 3.5), fill: "#ffffff", alpha: 0.6 },
        { d: curve(-10, 24, 0, 18, 10, 24), stroke: "#ff9ec4", width: 4, from: 1 },
        { d: circle(-24, -36, 4) + circle(24, -36, 4), fill: GOLD, from: 2 },
        { d: star(0, -48, 7, 3), fill: GOLD, from: 3 },
      ],
    },
  },
  shots: {
    splash: { layers: [{ d: rect(-14, -4, 28, 8, 4), fill: "#ff6fa8" }, { d: rect(-4, -14, 8, 28, 4), fill: "#7fd1c1" }, { d: rect(-12, -12, 7, 7, 3.5), fill: GOLD }] },
    pop: { layers: [{ d: circle(-10, 4, 16) + circle(10, 2, 18) + circle(0, -12, 15), fill: "#ffffff" }, { d: circle(4, -4, 5), fill: "#ffd7e6" }] },
  },
  critters: {
    normal: ant("#e0574f", "#7a2b2b"),
    quick: bean("#7fd36b", "#d8f7c8"),
    tough: bean("#ff8fc7", "#ffe0f0", 1.18),
    flyer: ant("#9a6ae0", "#4a2b7a", true),
    boss: {
      layers: [
        ...ant("#d9558f", "#7a2b52").layers,
        { d: poly(6, -14, 4, -30, 12, -22, 18, -34, 24, -22, 32, -30, 30, -14), fill: GOLD },
        { d: circle(18, -24, 2.6), fill: "#7fd1c1" },
      ],
    },
  },
  home: {
    layers: [
      { d: rect(-46, -26, 92, 64, 10), fill: "#ff8fa8" },
      { d: rect(-46, -26, 23, 16) + rect(0, -26, 23, 16) + rect(-23, -10, 23, 16) + rect(23, -10, 23, 16) + rect(-46, 6, 23, 16) + rect(0, 6, 23, 16) + rect(-23, 22, 23, 16) + rect(23, 22, 23, 16), fill: "#ffffff", alpha: 0.75 },
      { d: rect(-34, -8, 34, 26, 6), fill: "#c98b4a" },
      { d: curve(-30, -8, -17, -30, -4, -8), stroke: "#a86d33", width: 5 },
      { d: line(-34, 4, 0, 4), stroke: "#a86d33", width: 3 },
      { d: poly(8, 18, 40, 18, 40, -4), fill: "#fff3d6" },
      { d: poly(8, 18, 40, -4, 40, 2, 12, 18), fill: "#ff8fb8" },
      { d: circle(36, -8, 5), fill: "#e2384d" },
    ],
  },
  effects: {
    sparkles: ["#ff8fb8", "#7fd1c1", "#ffd166", "#ffffff", "#b48cff"],
    zap: "#ff6fa8",
    pulse: "#f0b070",
    burst: "#ffffff",
    range: "#ffffff",
    coin: "#ffd166",
    coinEdge: "#c99320",
    ink: INK,
    meter: "#ff6fa8",
    meterBack: "#ffffff",
  },
};
