import { test, expect } from "./fixtures.js";
import { KEY, PHONES, SIZES, allOpen, buildAt, offScreen, openMap, overflow, run, seed, settled, smallTargets, stepsIn } from "./helpers.js";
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
      expect(await offScreen(page, ".hud, .controls button, #pause, #wave")).toEqual([]);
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
    });
  });
}

// the sizes above and the shorter phones, for what depends on height and width
for (const [name, viewport] of Object.entries({ ...SIZES, ...PHONES })) {
  test.describe(name, () => {
    test.use({ viewport });

    test("the board stays put when the coins or the wave label change, and the label is all on screen", async ({ context }) => {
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
        seen.push({ name, ...now, off: await offScreen(page, "#wave") });
      }
      for (const s of seen) expect(s.board, `board at ${s.name} ("${s.label}") against ${seen[0].name}`).toEqual(seen[0].board);
      for (const s of seen) expect(s.off, `the label "${s.label}" at ${s.name} is all on screen`).toEqual([]);
    });
  });
}

test("sideways, the map stays centered between the counters and the tower choices", async ({ page }) => {
  await seed(page, allOpen());
  await page.goto("/");
  await openMap(page, "big-day");
  for (const [width, height] of [[740, 380], [900, 700], [820, 660], [568, 320], [1180, 820]]) {
    await page.setViewportSize({ width, height });
    await settled(page);
    const stage = await page.locator(".stage").boundingBox();
    expect(Math.abs(stage.x + stage.width / 2 - width / 2), `${width}x${height}`).toBeLessThan(1);
    expect((await page.locator(".hint").boundingBox()).x).toBeGreaterThanOrEqual(stage.x + stage.width);
    expect(Math.min(stage.width, stage.height)).toBeGreaterThanOrEqual(height * 0.75);
    const coins = await page.locator("#coins").boundingBox();
    expect(coins.x + coins.width).toBeLessThanOrEqual(stage.x);
    const spot = page.locator('[data-spot="0"]');
    const before = await spot.boundingBox();
    await spot.tap();
    await settled(page);
    expect(await spot.boundingBox()).toEqual(before);
    const choices = await page.locator(".choice").all();
    expect(choices).toHaveLength(4);
    for (const el of choices) expect((await el.boundingBox()).x).toBeGreaterThanOrEqual(stage.x + stage.width);
    expect(await offScreen(page, ".hud > *, .controls button, .choice, .spot")).toEqual([]);
    expect(await smallTargets(page)).toEqual([]);
    await spot.tap();
  }
  // The side cutouts and home bar take space away from both thumbs.
  await page.setViewportSize({ width: 740, height: 360 });
  await page.locator(".play").evaluate((el) => { el.style.padding = "0 48px 21px"; });
  await settled(page);
  await page.locator('[data-spot="0"]').tap();
  await settled(page);
  const start = await page.locator("#go").boundingBox();
  for (const el of await page.locator(".choice, #fast, #go, #pause, .count").all()) {
    const box = await el.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(48);
    expect(box.x + box.width).toBeLessThanOrEqual(740 - 48);
    expect(box.y + box.height).toBeLessThanOrEqual(360 - 21);
    if (await el.evaluate((node) => node.matches(".choice"))) expect(box.y + box.height).toBeLessThanOrEqual(start.y);
  }
  await page.locator("#build-splash").tap();
  await page.locator("#fast").tap();
  await expect(page.locator("#fast")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#go").tap();
  await expect(page.locator(".play")).toHaveAttribute("data-phase", "wave");
});

test("the last wave label leaves pause and speed clear above the home bar", async ({ page }) => {
  const map = MAPS.find((m) => m.id === "big-day");
  await page.setViewportSize({ width: 640, height: 260 });
  await seed(page, { ...allOpen(), [KEY.run]: saved(map, { coins: 9999, wave: map.waves.length - 1 }) }, { skin: "sweets" });
  await page.goto("/");
  await page.locator("#play").click();
  await page.locator(".play").evaluate((el) => { el.style.padding = "0 48px 21px"; });
  await expect(page.locator("#wave")).toHaveText("next: wave 10 of 10");
  await settled(page);
  const pause = await page.locator("#pause").boundingBox();
  const wave = await page.locator("#wave").boundingBox();
  const speed = await page.locator("#fast").boundingBox();
  expect(pause.y).toBeGreaterThanOrEqual(0);
  expect(wave.y + wave.height).toBeLessThan(speed.y);
  expect(speed.y + speed.height).toBeLessThanOrEqual(260 - 21);
  expect(Math.min(pause.height, speed.height)).toBeGreaterThanOrEqual(44);
});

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
