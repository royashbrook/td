import { test, expect } from "./fixtures.js";
import { KEY, SIZES, allOpen, buildAt, offScreen, openMap, overflow, run, seed, settled, smallTargets, stepsIn } from "./helpers.js";
import { MAPS } from "../src/content/maps.ts";
import { saveWorld } from "../src/engine/save.ts";
import { createWorld } from "../src/engine/sim.ts";

/** the game in progress on a map, with some of the world set by hand */
const saved = (map, over) => saveWorld(Object.assign(createWorld(map, 9), over));
/** a wave under way whose critters are a long way off, so nothing changes while it is measured */
const underWay = { phase: "wave", pending: [{ at: 1e9, kind: "normal", path: 0, hp: 12 }] };

for (const [name, viewport] of Object.entries(SIZES)) {
  test.describe(name, () => {
    test.use({ viewport });

    test("the menu fits with no page scroll, and every control is a finger wide", async ({ page }) => {
      await seed(page);
      await page.goto("/");
      await settled(page);
      expect(await overflow(page)).toBe(false);
      expect(await smallTargets(page)).toEqual([]);
      expect(await offScreen(page, "#play, #about, #howto, .skin")).toEqual([]);
    });

    test("play fits: the whole board, the counters and the buttons, all on screen", async ({ page }) => {
      await seed(page, allOpen());
      await page.goto("/");
      await openMap(page, "big-day");
      await settled(page);
      expect(await overflow(page)).toBe(false);
      expect(await offScreen(page, ".hud, .controls button, #pause")).toEqual([]);
      const stage = await page.locator(".stage").boundingBox();
      const board = await page.evaluate(() => {
        const c = document.querySelector(".stage canvas").getBoundingClientRect();
        return { w: c.width, h: c.height };
      });
      expect(Math.min(board.w, board.h)).toBeGreaterThan(Math.min(viewport.width, viewport.height) * 0.4);
      expect(stage.y + stage.height).toBeLessThanOrEqual(viewport.height + 1);
      expect(await smallTargets(page)).toEqual([]);
      // each build spot owns its own area: no two of them touch
      const touching = await page.evaluate(() => {
        const c = [...document.querySelectorAll(".spot")].map((el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 }; });
        return c.flatMap((p, i) => c.slice(i + 1).filter((q) => Math.hypot(p.x - q.x, p.y - q.y) < p.r + q.r).map(() => i));
      });
      expect(touching).toEqual([]);
      // the ring round a spot near each corner of the board stays on screen and clear to tap
      for (const spot of [0, 12]) {
        await page.locator(`[data-spot="${spot}"]`).click();
        await expect(page.locator(".ring-btn")).toHaveCount(4);
        expect(await offScreen(page, ".ring-btn")).toEqual([]);
        expect(await smallTargets(page)).toEqual([]);
        await page.locator(`[data-spot="${spot}"]`).click();
      }
    });

    test("the board stays put when the coins or the wave label change", async ({ context }) => {
      const map = MAPS.at(-1), n = map.waves.length;
      const states = [
        ["99 coins before the first wave", { coins: 99 }],
        ["150 coins before the first wave", { coins: 150 }],
        ["7 coins in wave 1", { coins: 7, wave: 1, ...underWay }],
        ["1234 coins in wave 1", { coins: 1234, wave: 1, ...underWay }],
        [`100 coins between waves ${n - 1} and ${n}`, { coins: 100, wave: n - 1 }],
        [`9999 coins in wave ${n}`, { coins: 9999, wave: n, ...underWay }],
      ];
      const seen = [];
      for (const [name, over] of states) {
        // a fresh tab each time: a page that is left writes its own game back as it goes
        for (const old of context.pages()) await old.close();
        const page = await context.newPage();
        await seed(page, { ...allOpen(), [KEY.run]: saved(map, over) });
        await page.goto("/");
        await page.locator("#play").click();
        await settled(page);
        const now = await page.evaluate(() => {
          const s = document.querySelector(".stage").getBoundingClientRect();
          const p = document.querySelector('[data-spot="0"]').getBoundingClientRect();
          return { label: document.querySelector("#wave").textContent, board: [s.x, s.y, s.width, s.height, p.x, p.y].map(Math.round) };
        });
        seen.push({ name, ...now });
      }
      for (const s of seen) expect(s.board, `board at ${s.name} ("${s.label}") against ${seen[0].name}`).toEqual(seen[0].board);
    });
  });
}

test("turning the ipad mid-game keeps the game, the board fits again, and pause is still there", async ({ page }) => {
  await page.setViewportSize(SIZES["ipad portrait"]);
  await seed(page, allOpen());
  await page.goto("/");
  await openMap(page, "zigzag");
  await buildAt(page, 0, "splash");
  await page.locator("#go").click();
  await expect.poll(async () => (await run(page)).critters).toBeGreaterThan(0);
  const before = await run(page);
  await page.setViewportSize(SIZES["ipad landscape"]);
  await settled(page);
  expect(await overflow(page)).toBe(false);
  expect(await offScreen(page, "#pause, #go, #fast, [data-spot]")).toEqual([]);
  const after = await run(page);
  expect(after.towers).toEqual(before.towers);
  expect(after.wave).toBe(before.wave);
  expect(after.step).toBeGreaterThanOrEqual(before.step);
  // the spot buttons moved with the board: each still sits over its own spot
  const spot = await page.locator('[data-spot="0"]').boundingBox();
  const canvas = await page.locator(".stage canvas").boundingBox();
  expect(spot.x).toBeGreaterThan(canvas.x);
  expect(spot.x + spot.width).toBeLessThan(canvas.x + canvas.width);
  await page.locator("#pause").click();
  await expect(page.getByRole("heading", { name: "paused" })).toBeVisible();
  expect(await stepsIn(page, 400)).toBe(0);
  await page.setViewportSize(SIZES["ipad portrait"]);
  await expect(page.locator("#resume")).toBeVisible();
  await page.locator("#resume").click();
  expect((await run(page)).towers).toEqual(before.towers);
});
