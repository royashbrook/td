import { readFileSync } from "node:fs";
import { expect } from "./fixtures.js";
import { MAPS } from "../src/content/maps.ts";
import { along } from "../src/engine/path.ts";
import { TOWERS } from "../src/engine/rules.ts";
import { saveWorld } from "../src/engine/save.ts";
import { build, createWorld, tracksOf } from "../src/engine/sim.ts";

export const GAME = JSON.parse(readFileSync("game.json", "utf8"));
export const KEY = {
  progress: `${GAME.id}:progress`,
  settings: `${GAME.id}:settings`,
  run: `${GAME.id}:run`,
  kept: `${GAME.id}:kept:`,
};
export const SIZES = {
  "ipad portrait": { width: 820, height: 1180 },
  "ipad landscape": { width: 1180, height: 820 },
  "phone portrait": { width: 390, height: 844 },
};
/** the phone the game is laid out for, and two shorter, narrower ones that are common too */
export const PHONES = {
  "phone portrait": SIZES["phone portrait"],
  "small phone": { width: 375, height: 667 },
  "smallest phone": { width: 360, height: 640 },
};
/** a phone on its side: the board fills the height, so there is no room above or under it */
export const SIDEWAYS = { "phone landscape": { width: 844, height: 390 } };

/** what the page is really holding */
export const state = (page) => page.evaluate(() => window.__game.state());
export const run = async (page) => (await state(page)).run;

/**
 * saves put in place before the page's own scripts run, once per tab. sound and music are off
 * unless asked for, and any skin can be chosen
 */
export async function seed(page, entries = {}, { sound = false, music = false, skin = "garden" } = {}) {
  const all = { [KEY.settings]: JSON.stringify({ v: 1, skin, sound, music }), ...entries };
  await page.addInitScript((list) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [k, v] of Object.entries(list)) if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
  }, all);
}

export const stars = (obj) => JSON.stringify({ v: 1, stars: obj });
/** progress with one star on every map, so every map is open */
export const allOpen = () => ({ [KEY.progress]: stars(Object.fromEntries(MAPS.map((m) => [m.id, 1]))) });

/** opens a map from the menu */
export async function openMap(page, id) {
  await page.locator(`[data-map="${id}"]`).click();
  await expect(page.locator(".play")).toBeVisible();
}

/** taps a build spot and picks a tower from its ring */
export async function buildAt(page, spot, kind) {
  await page.locator(`[data-spot="${spot}"]`).click();
  await page.locator(`#build-${kind}`).click();
  await expect(page.locator(`[data-spot="${spot}"]`)).toHaveAttribute("data-tower", kind);
}

/** a spot on this map and a distance along the first path that a tower there can reach */
function reachable(map, kind) {
  const t = tracksOf(map)[0];
  for (let spot = 0; spot < map.spots.length; spot++)
    for (let d = 1; d < t.length - 1; d += 0.1) {
      const p = along(t, d), s = map.spots[spot];
      if (Math.hypot(p.x - s.x, p.y - s.y) < TOWERS[kind].range[0] - 0.5) return { spot, d };
    }
  throw Error("no spot reaches the path");
}

/**
 * a game on its last wave with one critter, nearly shooed, in front of a tower: it is won in a moment.
 * on an earlier wave, that wave is cleared in a moment with no snack lost. `over` sets any more of the world
 */
export function almostWon(mapIndex = 0, wave = MAPS[mapIndex].waves.length, over = {}) {
  const map = MAPS[mapIndex];
  const w = createWorld(map, 9);
  const { spot, d } = reachable(map, "zap");
  build(w, map, spot, "zap");
  w.wave = wave;
  w.phase = "wave";
  w.critters = [{ id: 1, kind: "normal", path: 0, d, off: 0, hp: 0.5, max: 12, slowUntil: 0, slowBy: 1 }];
  w.nextId = 2;
  return saveWorld(Object.assign(w, over));
}

/**
 * a game on wave 1 with one snack left and a critter at the door: it is lost in a moment. with more
 * snacks, one goes and the wave is over. `over` sets any more of the world
 */
export function almostLost(mapIndex = 0, snacks = 1, over = {}) {
  const map = MAPS[mapIndex];
  const w = createWorld(map, 9);
  w.wave = 1;
  w.phase = "wave";
  w.snacks = snacks;
  w.critters = [{ id: 1, kind: "normal", path: 0, d: tracksOf(map)[0].length - 0.05, off: 0, hp: 12, max: 12, slowUntil: 0, slowBy: 1 }];
  w.nextId = 2;
  return saveWorld(Object.assign(w, over));
}

/** waves out entrance animations, so a control is measured at its real size */
export const settled = (page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {})));
  });

/** every visible control clears 44px on its short side */
export const smallTargets = (page) =>
  page.evaluate(() => {
    const open = [...document.querySelectorAll("dialog[open]")].pop();
    return [...(open ?? document).querySelectorAll("button, a[href], [role=button]")]
      .filter((el) => el.offsetParent !== null)
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && Math.min(r.width, r.height) < 44)
      .map(({ el, r }) => `${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  });

/** the page itself never scrolls */
export const overflow = (page) =>
  page.evaluate(() => {
    const d = document.documentElement;
    return d.scrollWidth > innerWidth + 1 || d.scrollHeight > innerHeight + 1;
  });
export const offScreen = (page, selector) =>
  page.evaluate((s) => [...document.querySelectorAll(s)].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1);
  }).map((el) => el.id || el.className), selector);

/** how many steps the game runs in `ms` of the page's own time */
export const stepsIn = (page, ms) =>
  page.evaluate(async (ms) => {
    const a = window.__game.state().run.step;
    await new Promise((r) => setTimeout(r, ms));
    return window.__game.state().run.step - a;
  }, ms);
